<?php
// Shared setup for the store API. Never served directly (see .htaccess).
declare(strict_types=1);

const ORDER_TTL_MINUTES = 30;
const LANGUAGES = ['PT', 'EN', 'ES', 'RU'];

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

/**
 * Give back the stock of pending orders whose reservation ran out. Runs on every request,
 * so no cron job is needed. Each order is claimed with a conditional UPDATE, so two
 * concurrent requests never restore the same order twice.
 */
function release_expired_reservations(PDO $pdo): void
{
    $expired = $pdo->query("SELECT id FROM orders WHERE status = 'pending' AND expires_at < UTC_TIMESTAMP()")->fetchAll();
    foreach ($expired as $row) {
        cancel_order($pdo, (int) $row['id'], 'expired');
    }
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
             SET v.quantity = v.quantity + l.quantity WHERE l.order_id = ?'
        );
        $restore->execute([$orderId]);
        $pdo->commit();
        return true;
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function format_euros(int $cents): string
{
    return number_format($cents / 100, 2, ',', '.') . ' €';
}
