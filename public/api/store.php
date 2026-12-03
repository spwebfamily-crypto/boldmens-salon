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

/** Create a hosted SumUp checkout for an order. Returns the checkout (id, hosted_checkout_url, ...). */
function sumup_create_checkout(array $order, string $expiresAtUtc): array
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
        // The reservation expires at the same moment, so a late payment is impossible.
        'valid_until' => gmdate('Y-m-d\TH:i:s\Z', strtotime($expiresAtUtc . ' UTC')),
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

/**
 * Bring an order in line with its SumUp checkout. Idempotent: emails are sent only by the
 * request that actually moves the order to "paid".
 */
function sync_order_with_checkout(PDO $pdo, array $order, array $checkout): array
{
    $status = $checkout['status'] ?? 'PENDING';
    $orderId = (int) $order['id'];

    if ($status === 'PAID') {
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
                         SET v.quantity = v.quantity - l.quantity WHERE l.order_id = ?'
                    )->execute([$orderId]);
                }
                $pdo->prepare("UPDATE orders SET status = 'paid', paid_at = UTC_TIMESTAMP(), transaction_code = ? WHERE id = ?")
                    ->execute([$checkout['transaction_code'] ?? null, $orderId]);
                $pdo->commit();
                $paid = find_order($pdo, 'reference', $order['reference']);
                send_order_emails($paid, order_lines($pdo, $orderId), $lateAfterRelease);
                return $paid;
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }
    } elseif ($status === 'FAILED' || $status === 'EXPIRED') {
        cancel_order($pdo, $orderId, $status === 'FAILED' ? 'cancelled' : 'expired');
    }

    return find_order($pdo, 'reference', $order['reference']);
}

function send_order_emails(array $order, array $lines, bool $stockWarning): void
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
        $stockWarning ? 'ATENÇÃO: o pagamento chegou depois de a reserva expirar. Confirme o stock destes artigos.' : null,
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

    send_mail($c['order_email_to'], 'Nova encomenda ' . $order['reference'] . ' (' . $total . ')', $salonBody);
    if ($customer) {
        send_mail($order['customer_email'], $customer[0], sprintf($customer[1], $order['reference'], implode("\n", $items), $total));
    }
}

function send_mail(string $to, string $subject, string $body): void
{
    $c = config();
    $headers = implode("\r\n", [
        'From: BoldMen\'s Salon <' . $c['order_email_from'] . '>',
        'Reply-To: ' . $c['order_email_to'],
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
    ]);
    $encodedSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    if (!@mail($to, $encodedSubject, $body, $headers)) {
        error_log('boldmens mail failed to ' . $to . ': ' . $subject);
    }
}
