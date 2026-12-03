<?php
// Bold Collection products: names, sizes and photos. Prices and stock are NOT here:
// they live in the `variants` table (edit them in phpMyAdmin). A variant with price 0
// is hidden from the store. Photos are served from public/loja/<handle>/.
declare(strict_types=1);

$sizes = static fn(string $handle): array => array_map(
    static fn(string $size): array => ['id' => "$handle-" . strtolower($size), 'size' => $size],
    ['S', 'M', 'L', 'XL'],
);
$single = static fn(string $handle): array => [['id' => $handle, 'size' => null]];
$photos = static fn(string $handle, int $count): array => array_map(
    static fn(int $n): string => "/loja/$handle/$n.jpg",
    range(1, $count),
);

return [
    [
        'handle' => 'bone-creme',
        'category' => 'HEADWEAR',
        'name' => ['PT' => 'Boné Creme', 'EN' => 'Cream Cap', 'ES' => 'Gorra Crema', 'RU' => 'Кремовая кепка'],
        'description' => [
            'PT' => 'Boné creme com pala preta e o símbolo BoldMen\'s bordado.',
            'EN' => 'Cream cap with a black brim and the embroidered BoldMen\'s mark.',
            'ES' => 'Gorra crema con visera negra y el símbolo BoldMen\'s bordado.',
            'RU' => 'Кремовая кепка с чёрным козырьком и вышитым знаком BoldMen\'s.',
        ],
        'images' => $photos('bone-creme', 5),
        'variants' => $single('bone-creme'),
    ],
    [
        'handle' => 'bone-preto',
        'category' => 'HEADWEAR',
        'name' => ['PT' => 'Boné Preto', 'EN' => 'Black Cap', 'ES' => 'Gorra Negra', 'RU' => 'Чёрная кепка'],
        'description' => [
            'PT' => 'Boné preto com o logo Bold Men bordado e mensagem nas costas.',
            'EN' => 'Black cap with the embroidered Bold Men logo and a message on the back.',
            'ES' => 'Gorra negra con el logo Bold Men bordado y un mensaje detrás.',
            'RU' => 'Чёрная кепка с вышитым логотипом Bold Men и надписью сзади.',
        ],
        'images' => $photos('bone-preto', 4),
        'variants' => $single('bone-preto'),
    ],
    [
        'handle' => 'meias-bold',
        'category' => 'ACCESSORIES',
        'name' => ['PT' => 'Meias Bold', 'EN' => 'Bold Socks', 'ES' => 'Calcetines Bold', 'RU' => 'Носки Bold'],
        'description' => [
            'PT' => 'Meias brancas BE BOLD com o símbolo bordado.',
            'EN' => 'White BE BOLD socks with the embroidered mark.',
            'ES' => 'Calcetines blancos BE BOLD con el símbolo bordado.',
            'RU' => 'Белые носки BE BOLD с вышитым знаком.',
        ],
        'images' => $photos('meias-bold', 4),
        'variants' => $single('meias-bold'),
    ],
    [
        'handle' => 'casaco-preto',
        'category' => 'OUTERWEAR',
        'name' => ['PT' => 'Casaco Preto', 'EN' => 'Black Hoodie', 'ES' => 'Sudadera Negra', 'RU' => 'Чёрное худи'],
        'description' => [
            'PT' => 'Casaco preto com capuz: "By Men For Men" à frente e BoldMen\'s Salon nas costas.',
            'EN' => 'Black hoodie: "By Men For Men" on the front and BoldMen\'s Salon on the back.',
            'ES' => 'Sudadera negra con capucha: "By Men For Men" delante y BoldMen\'s Salon detrás.',
            'RU' => 'Чёрное худи: «By Men For Men» спереди и BoldMen\'s Salon на спине.',
        ],
        'images' => $photos('casaco-preto', 4),
        'variants' => $sizes('casaco-preto'),
    ],
    [
        'handle' => 'casaco-creme',
        'category' => 'OUTERWEAR',
        'name' => ['PT' => 'Casaco Creme', 'EN' => 'Cream Hoodie', 'ES' => 'Sudadera Crema', 'RU' => 'Кремовое худи'],
        'description' => [
            'PT' => 'Casaco creme com capuz e BoldMen\'s Salon nas costas.',
            'EN' => 'Cream hoodie with BoldMen\'s Salon on the back.',
            'ES' => 'Sudadera crema con capucha y BoldMen\'s Salon detrás.',
            'RU' => 'Кремовое худи с надписью BoldMen\'s Salon на спине.',
        ],
        'images' => $photos('casaco-creme', 3),
        'variants' => $sizes('casaco-creme'),
    ],
    [
        'handle' => 't-shirt-preta',
        'category' => 'T-SHIRTS',
        'name' => ['PT' => 'T-shirt Preta', 'EN' => 'Black T-shirt', 'ES' => 'Camiseta Negra', 'RU' => 'Чёрная футболка'],
        'description' => [
            'PT' => 'T-shirt preta BoldMen\'s Lisbon.',
            'EN' => 'Black BoldMen\'s Lisbon T-shirt.',
            'ES' => 'Camiseta negra BoldMen\'s Lisbon.',
            'RU' => 'Чёрная футболка BoldMen\'s Lisbon.',
        ],
        'images' => $photos('t-shirt-preta', 1),
        'variants' => $sizes('t-shirt-preta'),
    ],
    [
        'handle' => 't-shirt-creme',
        'category' => 'T-SHIRTS',
        'name' => ['PT' => 'T-shirt Creme', 'EN' => 'Cream T-shirt', 'ES' => 'Camiseta Crema', 'RU' => 'Кремовая футболка'],
        'description' => [
            'PT' => 'T-shirt creme BoldMen\'s.',
            'EN' => 'Cream BoldMen\'s T-shirt.',
            'ES' => 'Camiseta crema BoldMen\'s.',
            'RU' => 'Кремовая футболка BoldMen\'s.',
        ],
        'images' => $photos('t-shirt-creme', 2),
        'variants' => $sizes('t-shirt-creme'),
    ],
];
