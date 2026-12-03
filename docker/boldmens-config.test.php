<?php
// Test-only config for the local Docker stack. Points SumUp at the local simulator.
return [
    'sumup_api_key' => 'test-key',
    'sumup_merchant_code' => 'MTEST001',
    'sumup_base_url' => 'http://localhost/__sumup',
    'site_url' => 'http://localhost:8090',
    'db_host' => 'db',
    'db_port' => 3306,
    'db_name' => 'store',
    'db_user' => 'store',
    'db_password' => 'store',
    'order_email_to' => 'salao@example.test',
    'order_email_from' => 'loja@example.test',
];
