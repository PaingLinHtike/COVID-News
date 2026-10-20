<?php

return [
    'telegram_enabled' => env('TELEGRAM_ENABLED', false),
    'bot_token' => env('TELEGRAM_BOT_TOKEN'),
    'webhook_secret' => env('TELEGRAM_WEBHOOK_SECRET'),
    'admin_chat_id' => env('TELEGRAM_ADMIN_CHAT_ID'),
    'admin_ids' => array_filter(array_map('trim', explode(',', env('TELEGRAM_ADMIN_IDS', '')))),
    // Database queue writes participate in the publication transaction.
    'queue_connection' => 'database',
    'keywords' => ['covid', 'coronavirus', 'sars-cov-2', 'long covid'],
    'max_feed_bytes' => 5 * 1024 * 1024,
    'max_items' => 100,
    'min_full_content_chars' => 400,
    'max_article_chars' => 100000,
];
