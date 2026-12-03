<?php
// GET /api/order.php?ref=BM-XXXXXX — order status for the page the buyer returns to.
// While an order is pending it asks SumUp directly, so a late or missed webhook is covered.
declare(strict_types=1);

require_once __DIR__ . '/store.php';

require_method('GET');
$reference = (string) ($_GET['ref'] ?? '');
if (!preg_match('/^BM-[A-F0-9]{6}$/', $reference)) {
    json_error(400, 'user', 'Invalid order reference');
}

$pdo = db();
$order = find_order($pdo, 'reference', $reference);
if (!$order) {
    json_error(404, 'user', 'Order not found');
}

if ($order['status'] === 'pending' && $order['sumup_checkout_id']) {
    try {
        $order = sync_order_with_checkout($pdo, $order, sumup_get_checkout($order['sumup_checkout_id']));
    } catch (Throwable $e) {
        error_log('boldmens order sync: ' . $e->getMessage()); // keep answering with what we know
    }
}

if ($order['status'] === 'paid' && $order['notified_at'] === null) {
    notify_paid_order($pdo, (int) $order['id']); // retry an email that did not go out
}

json_response(200, [
    'reference' => $order['reference'],
    'status' => $order['status'],
    'amount' => ['amount' => round($order['amount_cents'] / 100, 2), 'currencyCode' => 'EUR'],
]);
