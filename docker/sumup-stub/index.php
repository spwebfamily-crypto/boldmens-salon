<?php
// Minimal stand-in for the SumUp checkouts API, for local tests only.
//   POST /__sumup/v0.1/checkouts        create (records the request, status PENDING)
//   GET  /__sumup/v0.1/checkouts/{id}   retrieve
//   POST /__sumup/_set?id=..&status=..  test helper: change a checkout's status
//   GET  /__sumup/_last                 test helper: last create request body
//   POST /__sumup/_fail                 test helper: make the next create fail (503)
declare(strict_types=1);
header('Content-Type: application/json');
$file = '/tmp/sumup-stub.json';
$state = is_file($file) ? json_decode(file_get_contents($file), true) : ['checkouts' => [], 'last' => null, 'fail' => false];
$save = static function () use (&$state, $file) { file_put_contents($file, json_encode($state)); };
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$method = $_SERVER['REQUEST_METHOD'];

if ($path === '/__sumup/_set') {
    $state['checkouts'][$_GET['id']]['status'] = $_GET['status'];
    if ($_GET['status'] === 'PAID') {
        $state['checkouts'][$_GET['id']]['transaction_code'] = 'TTEST' . strtoupper(substr($_GET['id'], 0, 5));
    }
    $save();
    exit(json_encode(['ok' => true]));
}
if ($path === '/__sumup/_last') {
    exit(json_encode($state['last']));
}
if ($path === '/__sumup/_fail') {
    $state['fail'] = true;
    $save();
    exit(json_encode(['ok' => true]));
}
$headers = array_change_key_case(getallheaders(), CASE_LOWER);
if (($headers['authorization'] ?? '') !== 'Bearer test-key') {
    http_response_code(401);
    exit(json_encode(['error_code' => 'NOT_AUTHORIZED']));
}
if ($method === 'POST' && $path === '/__sumup/v0.1/checkouts') {
    if ($state['fail']) {
        $state['fail'] = false;
        $save();
        http_response_code(503);
        exit(json_encode(['message' => 'unavailable']));
    }
    $body = json_decode(file_get_contents('php://input'), true);
    $id = bin2hex(random_bytes(8));
    $state['last'] = $body;
    $state['checkouts'][$id] = $body + ['id' => $id, 'status' => 'PENDING', 'hosted_checkout_url' => "https://checkout.sumup.test/pay/$id"];
    $save();
    exit(json_encode($state['checkouts'][$id]));
}
if ($method === 'GET' && preg_match('#^/__sumup/v0\.1/checkouts/([a-f0-9]+)$#', $path, $m) && isset($state['checkouts'][$m[1]])) {
    exit(json_encode($state['checkouts'][$m[1]]));
}
http_response_code(404);
echo json_encode(['error_code' => 'NOT_FOUND']);
