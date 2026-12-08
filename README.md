# Matter Vault

Scan once. Recover anytime.

Experimental Home Assistant app (0.1.5). Add https://github.com/ricobach/HA-Matter-Vault as an app repository, install Matter Vault, start it and open the sidebar. Use HTTPS for camera access.

The image build downloads pinned jsQR 1.4.0 and its license; Python QR generation and all runtime assets are local. No internet is required at runtime. Supervisor ingress only; no published port. Admin-only sidebar is configured, but independent server-side verification of ingress user privileges remains a release blocker. Use only in a trusted test instance until verified.

Scan, select a Matter device, save and scan next. QR payloads are encrypted with AES-GCM; records are keyed by HA device ID and independent UUID. Names are dynamically resolved. Missing devices retain saved records. Back up the entire /data directory including vault.key; losing the key makes records unrecoverable. Do not share unencrypted backups.

Limitations: initial experimental implementation, not tested on HA hardware; ingress camera permissions, API access and offline behavior need verification. Manual matching, basic payload validation only (optional TLV not validated). Reassociation, serial persistence, manual reassociation and comprehensive integration testing are pending. Do not use as the only copy of commissioning codes.

## Portable backups (v0.1.5)

Open Backup & restore to export plain JSON or password-encrypted JSON (AES-256-GCM, scrypt N=131072/r=8/p=1, random salt and nonce). Plain files contain credentials: protect them. Encrypted files require the chosen password, not the original vault key. Both formats are versioned and usable on another installation. Import validates all records, previews counts, and merges new records transactionally. Existing UUID/device-ID collisions with different data are skipped and reported. Matching device ID and exact payload are duplicates even if names differ. Identical payloads on distinct device IDs are not assumed to be the same physical device. No replacement or deletion is performed. Unknown device IDs remain visible as unlinked; automatic reassociation between HA installations is not supported. The destination encrypts imported payloads with its own local key. Backups contain saved records only, not the HA registry. Maximum 16 MiB and 10,000 records. Keep originals until you have tested restoration.
