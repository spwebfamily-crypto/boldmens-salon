<?php
// TEMPLATE ONLY. Copy to the Hostinger home folder (NOT public_html) as boldmens-config.php
// and fill in the real values there. Never commit the real file or put keys in the site code.
return [
    'sumup_api_key' => 'sup_sk_...',          // SumUp: me.sumup.com → Settings → For Developers → API Keys
    'sumup_merchant_code' => 'MXXXXXXX',      // SumUp merchant code (sandbox has its own)
    'sumup_base_url' => 'https://api.sumup.com',
    'site_url' => 'https://www.your-domain.pt', // no trailing slash
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => 'u000000000_store',
    'db_user' => 'u000000000_store',
    'db_password' => '...',
    'order_email_to' => 'salon@your-domain.pt',   // receives every paid order
    'order_email_from' => 'loja@your-domain.pt',  // must be a mailbox on the Hostinger domain
];
