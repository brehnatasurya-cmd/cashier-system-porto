<?php

use Illuminate\Support\ServiceProvider;

return [
    'name' => env('APP_NAME', 'Cashier System'), 'env' => env('APP_ENV', 'production'),
    'debug' => (bool) env('APP_DEBUG', false), 'url' => env('APP_URL', 'http://localhost'),
    'timezone' => 'Asia/Jakarta', 'locale' => 'id', 'fallback_locale' => 'en',
    'cipher' => 'AES-256-CBC', 'key' => env('APP_KEY'), 'previous_keys' => [],
    'providers' => ServiceProvider::defaultProviders()->merge([App\Providers\AppServiceProvider::class])->toArray(),
    'maintenance' => ['driver' => env('APP_MAINTENANCE_DRIVER', 'file'), 'store' => env('APP_MAINTENANCE_STORE', 'database')],
];
