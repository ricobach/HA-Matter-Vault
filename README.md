# Matter Vault

Scan once. Recover anytime.

Home Assistant app for preserving original Matter commissioning QR payloads and associating them with physical devices.

## Requirements

- Offline runtime: bundle pinned jsQR 1.4.0 locally, including its license, and serve it from the app. No CDN, analytics, external fonts or runtime downloads. Generate QR codes locally too (server-side Python qrcode or bundled browser library).
- Reuse the proven mobile scanner workflow: yellow detection outline, stop and release camera after valid Matter payload, select device, save, scan next.
- Home Assistant ingress, HTTPS camera access, and device registry enumeration using server-side authenticated WebSocket API. Verify camera access in ingress separately from the dashboard proof of concept.
- Preserve the exact MT: payload, validate Base38 and Matter setup fields, and regenerate QR from the original string.
- Associate with Home Assistant device registry ID, not display name. Keep an independent UUID, optional serial number, vendor/product IDs and last known device metadata; support explicit reassociation after reset. Never delete records when a device disappears.
- Store encrypted payloads in persistent /data, keep encryption key out of Git, and support secure backup/restore including key recovery. Require admin authorization, prevent CSRF, never log secrets or serve them via public /local files.

## Implementation plan

1. Package an offline scanner and local QR generator.
2. Enumerate Matter devices and areas using Home Assistant API.
3. Add validated payload parsing, manual matching and encrypted storage.
4. Add recovery, reassociation and backup/restore.
5. Test on iOS Companion app and with internet access blocked.

Installation/build may require internet to acquire pinned dependencies; operation after installation must not.

Status: project initialization; the scanner dashboard proof of concept was tested separately. The installable app is not yet implemented.
