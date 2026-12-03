<?php
// SumUp client, order helpers and emails. Never served directly (see .htaccess).
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

/** @return array{0:int,1:array} HTTP status and decoded JSON body. */
function sumup_request(string $method, string $path, ?array $body = null): array
{
    $c = config();
    $url = rtrim($c['sumup_base_url'] ?? 'https://api.sumup.com', '/') . $path;
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_HTTPHEADER => [
            'Authorization: Bearer ' . $c['sumup_api_key'],
            'Content-Type: application/json',
            'Accept: application/json',
        ],
    ]);
    if ($body !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }
    $response = curl_exec($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    if ($response === false) {
        throw new RuntimeException('SumUp unreachable: ' . $error);
    }
    return [$status, json_decode((string) $response, true) ?? []];
}

/**
 * Create a hosted SumUp checkout for an order. SumUp stops accepting payment at $validUntilUtc,
 * which is a few minutes before our reservation ends.
 */
function sumup_create_checkout(array $order, string $validUntilUtc): array
{
    $c = config();
    $site = rtrim($c['site_url'], '/');
    [$status, $body] = sumup_request('POST', '/v0.1/checkouts', [
        'checkout_reference' => $order['reference'],
        'amount' => round($order['amount_cents'] / 100, 2),
        'currency' => 'EUR',
        'merchant_code' => $c['sumup_merchant_code'],
        'description' => "BoldMen's Salon — " . $order['reference'],
        'return_url' => $site . '/api/webhook.php',
        'redirect_url' => $site . '/secret?order=' . rawurlencode($order['reference']),
        'valid_until' => gmdate('Y-m-d\TH:i:s\Z', strtotime($validUntilUtc . ' UTC')),
        'hosted_checkout' => ['enabled' => true],
    ]);
    if ($status < 200 || $status >= 300 || empty($body['hosted_checkout_url']) || empty($body['id'])) {
        throw new RuntimeException('SumUp checkout failed (' . $status . '): ' . json_encode($body));
    }
    return $body;
}

function sumup_get_checkout(string $checkoutId): array
{
    [$status, $body] = sumup_request('GET', '/v0.1/checkouts/' . rawurlencode($checkoutId));
    if ($status !== 200) {
        throw new RuntimeException('SumUp checkout lookup failed (' . $status . ')');
    }
    return $body;
}

function find_order(PDO $pdo, string $column, string $value): ?array
{
    if (!in_array($column, ['reference', 'sumup_checkout_id'], true)) {
        throw new InvalidArgumentException('Unknown order column');
    }
    $stmt = $pdo->prepare("SELECT * FROM orders WHERE $column = ?");
    $stmt->execute([$value]);
    return $stmt->fetch() ?: null;
}

function order_lines(PDO $pdo, int $orderId): array
{
    $stmt = $pdo->prepare('SELECT variant_id, quantity, unit_price_cents FROM order_lines WHERE order_id = ? ORDER BY id');
    $stmt->execute([$orderId]);
    return $stmt->fetchAll();
}

/** True when SumUp's checkout is the one we created for this order, for the same money. */
function checkout_matches_order(array $order, array $checkout): bool
{
    return ($checkout['checkout_reference'] ?? null) === $order['reference']
        && strtoupper((string) ($checkout['currency'] ?? '')) === 'EUR'
        && (int) round(((float) ($checkout['amount'] ?? -1)) * 100) === (int) $order['amount_cents'];
}

/**
 * Bring an order in line with its SumUp checkout. Idempotent. A payment that arrives after its
 * reservation was released is still recorded (stock may go negative) and flagged for the salon.
 */
function sync_order_with_checkout(PDO $pdo, array $order, array $checkout): array
{
    $status = $checkout['status'] ?? 'PENDING';
    $orderId = (int) $order['id'];

    if ($status === 'PAID') {
        if (!checkout_matches_order($order, $checkout)) {
            error_log('boldmens: SumUp checkout does not match order ' . $order['reference'] . ': ' . json_encode($checkout));
            return find_order($pdo, 'reference', $order['reference']);
        }
        $pdo->beginTransaction();
        try {
            $current = $pdo->prepare('SELECT status FROM orders WHERE id = ? FOR UPDATE');
            $current->execute([$orderId]);
            $was = $current->fetchColumn();
            $lateAfterRelease = in_array($was, ['expired', 'cancelled'], true);
            if ($was === 'pending' || $lateAfterRelease) {
                if ($lateAfterRelease) {
                    // Stock was already given back; take it again so the counts stay true.
                    $pdo->prepare(
                        'UPDATE variants v JOIN order_lines l ON l.variant_id = v.variant_id
                         SET v.quantity = v.quantity - CAST(l.quantity AS SIGNED) WHERE l.order_id = ?'
                    )->execute([$orderId]);
                }
                $pdo->prepare(
                    "UPDATE orders SET status = 'paid', paid_at = UTC_TIMESTAMP(), transaction_code = ?, stock_warning = ? WHERE id = ?"
                )->execute([$checkout['transaction_code'] ?? null, $lateAfterRelease ? 1 : 0, $orderId]);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
        notify_paid_order($pdo, $orderId);
    } elseif ($status === 'FAILED' || $status === 'EXPIRED') {
        cancel_order($pdo, $orderId, $status === 'FAILED' ? 'cancelled' : 'expired');
    }

    return find_order($pdo, 'reference', $order['reference']);
}

/**
 * When a reservation runs out, ask SumUp before giving the stock back: a paid order whose
 * webhook never arrived must not be voided. Runs on every request (no cron) and never fails it.
 */
function release_expired_reservations(PDO $pdo): void
{
    try {
        $expired = $pdo->query(
            "SELECT * FROM orders WHERE status = 'pending' AND expires_at < UTC_TIMESTAMP()"
        )->fetchAll();
        foreach ($expired as $order) {
            if ($order['sumup_checkout_id']) {
                try {
                    $checkout = sumup_get_checkout($order['sumup_checkout_id']);
                    if (($checkout['status'] ?? '') === 'PAID') {
                        sync_order_with_checkout($pdo, $order, $checkout);
                        continue;
                    }
                } catch (Throwable $e) {
                    $graceEnds = strtotime($order['expires_at'] . ' UTC') + SUMUP_UNREACHABLE_GRACE_MINUTES * 60;
                    if (time() < $graceEnds) {
                        error_log('boldmens: SumUp unreachable, keeping ' . $order['reference'] . ': ' . $e->getMessage());
                        continue; // try again on a later request
                    }
                }
            }
            cancel_order($pdo, (int) $order['id'], 'expired');
        }
    } catch (Throwable $e) {
        error_log('boldmens release: ' . $e->getMessage());
    }
}

/** Send the paid-order emails once; retried on later requests until the salon email goes out. */
function notify_paid_order(PDO $pdo, int $orderId): void
{
    $stmt = $pdo->prepare("SELECT * FROM orders WHERE id = ? AND status = 'paid' AND notified_at IS NULL");
    $stmt->execute([$orderId]);
    $order = $stmt->fetch();
    if (!$order) {
        return;
    }
    try {
        if (send_order_emails($order, order_lines($pdo, $orderId))) {
            $pdo->prepare('UPDATE orders SET notified_at = UTC_TIMESTAMP() WHERE id = ? AND notified_at IS NULL')
                ->execute([$orderId]);
        }
    } catch (Throwable $e) {
        error_log('boldmens notify ' . $order['reference'] . ': ' . $e->getMessage());
    }
}

/** @return bool whether the salon email was accepted for delivery */
function send_order_emails(array $order, array $lines): bool
{
    $c = config();
    $index = variant_index();
    $language = $order['language'] ?? 'PT';
    $items = array_map(static function (array $line) use ($index): string {
        $variant = $index[$line['variant_id']] ?? null;
        $name = $variant ? $variant['product']['name']['PT'] : $line['variant_id'];
        $size = $variant && $variant['size'] ? ' — tamanho ' . $variant['size'] : '';
        return sprintf('- %d × %s%s (%s)', $line['quantity'], $name, $size, format_euros((int) $line['unit_price_cents']));
    }, $lines);
    $total = format_euros((int) $order['amount_cents']);

    $salonBody = implode("\n", array_filter([
        'Nova encomenda paga — levantamento no salão.',
        $order['stock_warning'] ? 'ATENÇÃO: o pagamento chegou depois de a reserva expirar e o artigo pode já ter sido vendido. Confirme o stock.' : null,
        '',
        'Referência: ' . $order['reference'],
        'Código SumUp: ' . ($order['transaction_code'] ?? '—'),
        '',
        ...$items,
        'Total: ' . $total,
        '',
        'Cliente: ' . $order['customer_name'],
        'Email: ' . $order['customer_email'],
        'Telefone: ' . $order['customer_phone'],
    ], static fn($line) => $line !== null));

    $customer = [
        'PT' => ['Encomenda confirmada — BoldMen\'s Salon', "Obrigado pela sua compra!\n\nReferência: %s\n%s\nTotal: %s\n\nLevante no salão: Rua 9 de Abril 99A, 2765-609 São Pedro do Estoril.\nHorário: seg–sex 10h–19h, sáb 09h–16h.\nAvisaremos quando estiver pronta (normalmente em 24h)."],
        'EN' => ['Order confirmed — BoldMen\'s Salon', "Thank you for your order!\n\nReference: %s\n%s\nTotal: %s\n\nPick up at the salon: Rua 9 de Abril 99A, 2765-609 São Pedro do Estoril.\nHours: Mon–Fri 10:00–19:00, Sat 09:00–16:00.\nWe'll let you know when it's ready (usually within 24h)."],
        'ES' => ['Pedido confirmado — BoldMen\'s Salon', "¡Gracias por tu compra!\n\nReferencia: %s\n%s\nTotal: %s\n\nRecógelo en el salón: Rua 9 de Abril 99A, 2765-609 São Pedro do Estoril.\nHorario: lun–vie 10h–19h, sáb 09h–16h.\nTe avisaremos cuando esté listo (normalmente en 24h)."],
        'RU' => ['Заказ подтверждён — BoldMen\'s Salon', "Спасибо за покупку!\n\nНомер заказа: %s\n%s\nИтого: %s\n\nСамовывоз из салона: Rua 9 de Abril 99A, 2765-609 São Pedro do Estoril.\nЧасы работы: пн–пт 10:00–19:00, сб 09:00–16:00.\nМы сообщим, когда заказ будет готов (обычно в течение 24 ч)."],
    ][$language] ?? null;

    // The salon can answer the customer straight from its inbox.
    $salonOk = send_mail($c['order_email_to'], 'Nova encomenda ' . $order['reference'] . ' (' . $total . ')', $salonBody, $order['customer_email']);
    if ($customer) {
        send_mail($order['customer_email'], $customer[0], sprintf($customer[1], $order['reference'], implode("\n", $items), $total), $c['order_email_to']);
    }
    return $salonOk;
}

function send_mail(string $to, string $subject, string $body, string $replyTo): bool
{
    $c = config();
    $from = $c['order_email_from'];
    $headers = implode("\r\n", [
        'From: BoldMen\'s Salon <' . $from . '>',
        'Reply-To: ' . $replyTo,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ]);
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    // The envelope sender (-f) matches From, so SPF/DMARC line up on the shop's own domain.
    $ok = @mail($to, $encodedSubject, $body, $headers, '-f' . $from);
    if (!$ok) {
        error_log('boldmens mail failed to ' . $to . ': ' . $subject);
    }
    return $ok;
}
