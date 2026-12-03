<?php
// Shared setup for the store API. Never served directly (see .htaccess).
declare(strict_types=1);

// SumUp stops accepting payment after PAYMENT_WINDOW_MINUTES; we keep the stock a little
// longer so a payment finishing at the last second never meets released stock.
const PAYMENT_WINDOW_MINUTES = 20;
const RESERVATION_GRACE_MINUTES = 5;
// If SumUp cannot be reached when a reservation ends, keep it this long before giving up.
const SUMUP_UNREACHABLE_GRACE_MINUTES = 120;
const MAX_UNITS_PER_LINE = 5;
const MAX_OPEN_ORDERS_PER_CUSTOMER = 2;
const MAX_OPEN_ORDERS_PER_IP = 5;
const LANGUAGES = ['PT', 'EN', 'ES', 'RU'];

// Floats such as 19.99 must reach SumUp as 19.99, whatever the host's php.ini says.
ini_set('serialize_precision', '-1');

/**
 * Private configuration. On Hostinger it lives in the home folder, two levels above
 * public_html/api, so it is never reachable from the web and never committed.
 */
function config(): array
{
    static $config = null;
    if ($config === null) {
        $path = getenv('BOLDMENS_CONFIG') ?: dirname(__DIR__, 2) . '/boldmens-config.php';
        if (!is_file($path)) {
            json_error(503, 'config', 'Store is not configured');
        }
        $config = require $path;
    }
    return $config;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        try {
            $pdo = new PDO(
                sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['db_host'], $c['db_port'] ?? 3306, $c['db_name']),
                $c['db_user'],
                $c['db_password'],
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC],
            );
        } catch (PDOException $e) {
            error_log('boldmens db: ' . $e->getMessage());
            json_error(503, 'config', 'Store database is unavailable');
        }
    }
    return $pdo;
}

function json_response(int $status, array $data): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_error(int $status, string $kind, string $message): never
{
    json_response($status, ['error' => ['kind' => $kind, 'message' => $message]]);
}

function require_method(string $method): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== $method) {
        header('Allow: ' . $method);
        json_error(405, 'user', 'Method not allowed');
    }
}

function read_json_body(): array
{
    // JSON only: a cross-site form or text/plain POST cannot reach the checkout.
    $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if ($type !== 'application/json') {
        json_error(415, 'user', 'Expected application/json');
    }
    $raw = file_get_contents('php://input') ?: '';
    $data = json_decode($raw, true);
    if (!is_array($data)) {
        json_error(400, 'user', 'Invalid JSON body');
    }
    return $data;
}

function language_param(?string $value): string
{
    $value = strtoupper((string) $value);
    return in_array($value, LANGUAGES, true) ? $value : 'PT';
}

/** Product definitions (names, sizes, photos) keyed by handle. Prices and stock live in the DB. */
function catalog(): array
{
    static $catalog = null;
    if ($catalog === null) {
        $catalog = require __DIR__ . '/catalog-data.php';
    }
    return $catalog;
}

/** Map of variant id => ['handle' => ..., 'size' => ..., 'product' => product definition]. */
function variant_index(): array
{
    $index = [];
    foreach (catalog() as $product) {
        foreach ($product['variants'] as $variant) {
            $index[$variant['id']] = ['handle' => $product['handle'], 'size' => $variant['size'], 'product' => $product];
        }
    }
    return $index;
}

/** Move a pending order to a final non-paid status and restore its stock. Idempotent. */
function cancel_order(PDO $pdo, int $orderId, string $status): bool
{
    $pdo->beginTransaction();
    try {
        $claim = $pdo->prepare("UPDATE orders SET status = ? WHERE id = ? AND status = 'pending'");
        $claim->execute([$status, $orderId]);
        if ($claim->rowCount() !== 1) {
            $pdo->rollBack();
            return false;
        }
        $restore = $pdo->prepare(
            'UPDATE variants v JOIN order_lines l ON l.variant_id = v.variant_id
             SET v.quantity = v.quantity + CAST(l.quantity AS SIGNED) WHERE l.order_id = ?'
        );
        $restore->execute([$orderId]);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

function format_euros(int $cents): string
{
    return number_format($cents / 100, 2, ',', '.') . ' €';
}
