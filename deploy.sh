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
    --exclude='vendor/'
    --exclude='public/files/'
    --exclude='.phpunit.result.cache'
    --exclude='access.log'
)

echo "Deploying to ${PROD_HOST}:${PROD_PATH}..."
rsync -avz --delete "${EXCLUDES[@]}" \
    "${SCRIPT_DIR}/" \
    "${PROD_HOST}:${PROD_PATH}"

echo ""
echo "Running post-deploy commands..."
ssh "${PROD_HOST}" "cd ${PROD_PATH} && composer install --no-dev --optimize-autoloader && php -r 'opcache_reset();' && php artisan config:cache && php artisan route:cache && php artisan view:cache && php artisan view:clear && npm run build"

echo ""
echo "✓ Deploy complete!"
