#!/bin/bash

PROD_HOST="ryan@hellyer.kiwi"
PROD_PATH="/var/www/spamannihilator.com/"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

EXCLUDES=(
    --exclude='.env'
    --exclude='.env.*'
    --exclude='.git/'
    --exclude='.gitignore'
    --exclude='storage/'
    --exclude='logs/'
    --exclude='database/'
    --exclude='bootstrap/cache/'
    --exclude='public/storage/'
    --exclude='public/storage'
    --exclude='node_modules/'
    --exclude='/vendor/'
    --exclude='public/files/'
    --exclude='.phpunit.result.cache'
    --exclude='access.log'
)

echo "Putting site into maintenance mode..."
ssh "${PROD_HOST}" "cd ${PROD_PATH} && php8.4 artisan down --retry=60"

echo ""
echo "Deploying to ${PROD_HOST}:${PROD_PATH}..."
rsync -avz --delete "${EXCLUDES[@]}" \
    "${SCRIPT_DIR}/" \
    "${PROD_HOST}:${PROD_PATH}"

echo ""
echo "Running post-deploy commands..."
ssh "${PROD_HOST}" "cd ${PROD_PATH} && composer install --no-dev --optimize-autoloader && php8.4 artisan optimize:clear && php8.4 artisan config:cache && php8.4 artisan route:cache && php8.4 artisan view:cache && npm run build && /home/ryan/.config/composer/vendor/bin/cachetool opcache:reset --fcgi=/run/php/php8.4-fpm-ryan.sock && php8.4 artisan up && curl -sk -o /dev/null https://spam-destroyer.com/"

echo ""
echo "✓ Deploy complete!"
