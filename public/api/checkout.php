<?php
// POST /api/checkout.php — reserve stock, create the order and a SumUp hosted checkout.
// Body: { lines: [{ variantId, quantity }], customer: { name, email, phone }, language,
//         replaceReference? } — replaceReference is the buyer's own unpaid order to replace.
// Prices always come from the database, never from the browser.
declare(strict_types=1);

require_once __DIR__ . '/store.php';

require_method('POST');
$input = read_json_body();
$language = language_param($input['language'] ?? null);

// --- validate the request -------------------------------------------------------------
$lines = $input['lines'] ?? null;
if (!is_array($lines) || count($lines) === 0 || count($lines) > 20) {
    json_error(400, 'user', 'The cart is empty or too large');
}
$index = variant_index();
$quantities = [];
foreach ($lines as $line) {
    $id = is_array($line) ? ($line['variantId'] ?? null) : null;
    $quantity = is_array($line) ? ($line['quantity'] ?? null) : null;
    if (!is_string($id) || !isset($index[$id]) || !is_int($quantity) || $quantity < 1 || $quantity > MAX_UNITS_PER_LINE) {
        json_error(400, 'user', 'Invalid cart line');
    }
    $quantities[$id] = ($quantities[$id] ?? 0) + $quantity;
    if ($quantities[$id] > MAX_UNITS_PER_LINE) {
        json_error(400, 'user', 'Too many units of one item');
    }
}

$customer = is_array($input['customer'] ?? null) ? $input['customer'] : [];
$name = trim((string) ($customer['name'] ?? ''));
$email = trim((string) ($customer['email'] ?? ''));
$phone = trim((string) ($customer['phone'] ?? ''));
if ($name === '' || mb_strlen($name) > 120) {
    json_error(400, 'user', 'Name is required');
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($email) > 190) {
    json_error(400, 'user', 'A valid email is required');
}
if (!preg_match('/^\+?[0-9 ()-]{6,25}$/', $phone)) {
    json_error(400, 'user', 'A valid phone number is required');
}

$pdo = db();
release_expired_reservations($pdo);

// --- the buyer comes back from an abandoned payment: free their own reservation -------
$replace = $input['replaceReference'] ?? null;
if (is_string($replace) && preg_match('/^BM-[A-F0-9]{6}$/', $replace)) {
    $previous = find_order($pdo, 'reference', $replace);
    if ($previous && $previous['status'] === 'pending' && strcasecmp($previous['customer_email'], $email) === 0) {
        try {
            $checkout = $previous['sumup_checkout_id'] ? sumup_get_checkout($previous['sumup_checkout_id']) : ['status' => 'FAILED'];
            if (($checkout['status'] ?? '') === 'PAID') {
                sync_order_with_checkout($pdo, $previous, $checkout);
                json_response(409, ['error' => ['kind' => 'already_paid', 'message' => 'That order is already paid', 'reference' => $replace]]);
            }
            cancel_order($pdo, (int) $previous['id'], 'cancelled');
        } catch (Throwable $e) {
            error_log('boldmens replace ' . $replace . ': ' . $e->getMessage()); // keep it; normal stock rules apply
        }
    }
}

// --- limit open (unpaid) orders, so nobody can hold all the stock with fake details ------
$open = $pdo->prepare(
    "SELECT
        SUM(customer_email = ? OR customer_phone = ?) AS by_customer,
        SUM(client_ip = ?) AS by_ip
     FROM orders WHERE status = 'pending' AND expires_at > UTC_TIMESTAMP()"
);
$open->execute([$email, $phone, client_ip()]);
$counts = $open->fetch();
if ((int) $counts['by_customer'] >= MAX_OPEN_ORDERS_PER_CUSTOMER || (int) $counts['by_ip'] >= MAX_OPEN_ORDERS_PER_IP) {
    json_error(429, 'limit', 'Too many open orders; finish or wait for the previous payment');
}

// --- reserve stock and create the order in one transaction ----------------------------
// SumUp closes the payment window a few minutes before our reservation ends.
$validUntil = gmdate('Y-m-d H:i:s', time() + PAYMENT_WINDOW_MINUTES * 60);
$expiresAt = gmdate('Y-m-d H:i:s', time() + (PAYMENT_WINDOW_MINUTES + RESERVATION_GRACE_MINUTES) * 60);
$pdo->beginTransaction();
try {
    ksort($quantities); // lock rows in a stable order to avoid deadlocks
    $amount = 0;
    $priced = [];
    $lock = $pdo->prepare('SELECT price_cents, quantity FROM variants WHERE variant_id = ? FOR UPDATE');
    foreach ($quantities as $id => $quantity) {
        $lock->execute([$id]);
        $row = $lock->fetch();
        if (!$row || (int) $row['price_cents'] <= 0) {
            $pdo->rollBack();
            json_error(409, 'user', 'An item is no longer available');
        }
        if ((int) $row['quantity'] < $quantity) {
            $pdo->rollBack();
            json_response(409, ['error' => [
                'kind' => 'stock',
                'message' => 'Not enough stock',
                'variantId' => $id,
                'quantityAvailable' => max(0, (int) $row['quantity']),
            ]]);
        }
        $priced[$id] = (int) $row['price_cents'];
        $amount += $priced[$id] * $quantity;
    }

    $reference = null;
    $insertOrder = $pdo->prepare(
        "INSERT INTO orders (reference, status, amount_cents, customer_name, customer_email, customer_phone, language, client_ip, created_at, expires_at)
         VALUES (?, 'pending', ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(), ?)"
    );
    for ($attempt = 0; $attempt < 5 && $reference === null; $attempt++) {
        $candidate = 'BM-' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
        try {
            $insertOrder->execute([$candidate, $amount, $name, $email, $phone, $language, client_ip(), $expiresAt]);
            $reference = $candidate;
        } catch (PDOException $e) {
            if ($e->getCode() !== '23000') {
                throw $e; // only retry on a duplicate reference
            }
        }
    }
    if ($reference === null) {
        throw new RuntimeException('Could not allocate an order reference');
    }
    $orderId = (int) $pdo->lastInsertId();

    $insertLine = $pdo->prepare('INSERT INTO order_lines (order_id, variant_id, quantity, unit_price_cents) VALUES (?, ?, ?, ?)');
    $take = $pdo->prepare('UPDATE variants SET quantity = quantity - ? WHERE variant_id = ?');
    foreach ($quantities as $id => $quantity) {
        $insertLine->execute([$orderId, $id, $quantity, $priced[$id]]);
        $take->execute([$quantity, $id]);
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('boldmens checkout: ' . $e->getMessage());
    json_error(500, 'network', 'Could not create the order');
}

// --- hand over to SumUp -----------------------------------------------------------------
$order = ['reference' => $reference, 'amount_cents' => $amount];
try {
    $checkout = sumup_create_checkout($order, $validUntil);
} catch (Throwable $e) {
    error_log('boldmens sumup: ' . $e->getMessage());
    cancel_order($pdo, $orderId, 'cancelled'); // give the stock back
    json_error(502, 'network', 'Payment provider unavailable');
}

try {
    $pdo->prepare('UPDATE orders SET sumup_checkout_id = ? WHERE id = ?')->execute([$checkout['id'], $orderId]);
} catch (Throwable $e) {
    error_log('boldmens checkout id ' . $reference . ': ' . $e->getMessage());
    json_error(500, 'network', 'Could not start the payment');
}
json_response(200, ['reference' => $reference, 'url' => $checkout['hosted_checkout_url']]);
