# Invoice Ninja Dokploy Template

This directory contains the necessary files to deploy **Invoice Ninja v5** on Dokploy.

## Files
- `meta.json`: General information and branding for the Dokploy template gallery.
- `template.toml`: Configuration for Dokploy's UI, defining services and environment variables.
- `docker-compose.yml`: The multi-container stack definition.

## Deployment Steps
1. Copy this folder to your Dokploy templates directory or use the provided fields in the Dokploy UI.
2. Ensure you generate a valid `APP_KEY` using:
   ```bash
   docker run --rm invoiceninja/invoiceninja:5 php artisan key:generate --show
   ```
3. Set the `APP_URL` to your intended public domain.
4. Deploy the stack.

## Notes
- By default, this template uses MariaDB 10.6 and Redis Alpine.
- The `dokploy-network` must exist as an external network.
