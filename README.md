# Matter Vault

Scan once. Recover anytime.

Experimental Home Assistant app (0.1.0). Add https://github.com/ricobach/HA-Matter-Vault as an app repository, install Matter Vault, start it and open the sidebar. Use HTTPS for camera access.

The image build downloads pinned jsQR 1.4.0 and its license; Python QR generation and all runtime assets are local. No internet is required at runtime. Supervisor ingress only; no published port. Admin-only sidebar is configured, but independent server-side verification of ingress user privileges remains a release blocker. Use only in a trusted test instance until verified.

Scan, select a Matter device, save and scan next. QR payloads are encrypted with AES-GCM; records are keyed by HA device ID and independent UUID. Names are dynamically resolved. Missing devices retain saved records. Back up the entire /data directory including vault.key; losing the key makes records unrecoverable. Do not share unencrypted backups.

Limitations: initial experimental implementation, not tested on HA hardware; ingress camera permissions, API access and offline behavior need verification. Manual matching, basic payload validation only (optional TLV not validated). Reassociation, serial persistence, full backup/restore UI and automated tests are pending. Do not use as the only copy of commissioning codes.
