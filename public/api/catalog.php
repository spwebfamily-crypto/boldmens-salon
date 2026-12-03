<?php
// GET /api/catalog.php?lang=PT — products with live price and stock, in the shape the site uses.
declare(strict_types=1);

require_once __DIR__ . '/store.php';

require_method('GET');
$language = language_param($_GET['lang'] ?? null);
$pdo = db();
release_expired_reservations($pdo);

$rows = $pdo->query('SELECT variant_id, price_cents, quantity FROM variants')->fetchAll();
$byVariant = [];
foreach ($rows as $row) {
    $byVariant[$row['variant_id']] = $row;
}

$money = static fn(int $cents): array => ['amount' => round($cents / 100, 2), 'currencyCode' => 'EUR'];
$products = [];
foreach (catalog() as $product) {
    $variants = [];
    foreach ($product['variants'] as $variant) {
        $row = $byVariant[$variant['id']] ?? null;
        if (!$row || (int) $row['price_cents'] <= 0) {
            continue; // no price yet: not for sale
        }
        $quantity = max(0, (int) $row['quantity']);
        $variants[] = [
            'id' => $variant['id'],
            'size' => $variant['size'],
            'price' => $money((int) $row['price_cents']),
            'available' => $quantity > 0,
            'quantityAvailable' => $quantity,
        ];
    }
    if (!$variants) {
        continue;
    }
    $name = $product['name'][$language] ?? $product['name']['PT'];
    $cheapest = min(array_map(static fn(array $v): float => $v['price']['amount'], $variants));
    $products[] = [
        'id' => $product['handle'],
        'handle' => $product['handle'],
        'name' => $name,
        'category' => $product['category'],
        'description' => $product['description'][$language] ?? $product['description']['PT'],
        'images' => array_map(static fn(string $url): array => ['url' => $url, 'alt' => $name], $product['images']),
        'price' => ['amount' => $cheapest, 'currencyCode' => 'EUR'],
        'variants' => $variants,
        'hasSizes' => $variants[0]['size'] !== null,
        'soldOut' => !array_filter($variants, static fn(array $v): bool => $v['available']),
    ];
}

json_response(200, ['products' => $products]);
