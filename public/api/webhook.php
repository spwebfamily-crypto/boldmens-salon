<?php
// POST /api/webhook.php — SumUp calls this when a checkout changes status.
// The call is not signed, so we never trust its body: we re-fetch the checkout from SumUp.
declare(strict_types=1);

require_once __DIR__ . '/store.php';

require_method('POST');
$event = json_decode(file_get_contents('php://input') ?: '', true);
$checkoutId = is_array($event) ? ($event['id'] ?? null) : null;

if (is_array($event) && ($event['event_type'] ?? '') === 'CHECKOUT_STATUS_CHANGED' && is_string($checkoutId) && $checkoutId !== '') {
    try {
        $pdo = db();
        $order = find_order($pdo, 'sumup_checkout_id', $checkoutId);
        if ($order) {
            sync_order_with_checkout($pdo, $order, sumup_get_checkout($checkoutId));
        }
    } catch (Throwable $e) {
        error_log('boldmens webhook: ' . $e->getMessage());
        http_response_code(500); // SumUp retries after 1 min, 5 min, 20 min and 2 h
        exit;
    }
}

// Unknown events and unknown checkouts are acknowledged and ignored, as SumUp recommends.
http_response_code(204);
