#!/bin/sh
set -eu

mkdir -p /var/www/html/storage/app/public
chown -R www-data:www-data /var/www/html/storage/app/public
php artisan storage:link --force
exec apache2-foreground
