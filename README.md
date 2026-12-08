<p align="center">
  <img src="matter_vault/icon.png" width="112" alt="Matter Vault logo">
</p>

<h1 align="center">Matter Vault</h1>
<p align="center"><strong>Scan once. Recover anytime.</strong></p>
<p align="center">A local Matter commissioning credential registry for Home Assistant.</p>

![Version](https://img.shields.io/badge/version-0.1.9-03a9f4)
![Architecture](https://img.shields.io/badge/architecture-amd64%20%7C%20aarch64-blue)
![Runtime](https://img.shields.io/badge/runtime-offline-green)

## Why Matter Vault?

Matter devices often have their original commissioning QR codes printed on the device itself. Once a bulb, sensor or switch has been installed in an inaccessible location, retrieving that label can be inconvenient.

Matter Vault lets you capture the original commissioning payload once, associate it with a device in Home Assistant and retrieve it later when you need to recommission the device. It runs locally as a Home Assistant app (formerly called an add-on), with a mobile-friendly interface accessible through Home Assistant ingress.

Matter Vault does not retrieve the original commissioning secret from an already commissioned device, commission devices itself, or replace a Matter controller.

## Features

| Feature | Description |
| --- | --- |
| Live QR scanning | Rear camera, yellow detection outline, automatic camera shutdown after detection |
| Difficult QR recognition | Multiple image scales, cropped regions, contrast stretching, black-and-white thresholding and inverted QR decoding |
| Camera controls | Requests 1920 × 1080; zoom, flashlight and continuous autofocus where supported |
| Scan from photo | Decode a photograph locally using multiple resolutions, crops and contrast strategies |
| Manual payload entry | Paste the complete original `MT:` string and validate it |
| Device inventory | Retrieve Matter devices from Home Assistant and group them by area |
| Device identity | Associate saved credentials with the Home Assistant Device ID, not the display name |
| Registration overview | Device counts, registered/missing indicators, search and refresh |
| QR recovery | Expand a device row to regenerate its original commissioning QR code |
| Manual pairing code | Generate 11- or 21-digit codes, with Verhoeff checksum and clipboard support |
| Encrypted storage | AES-256-GCM protection of commissioning payloads in SQLite |
| Backup and restore | Plain JSON or password-encrypted JSON, with preview and non-destructive merge |
| Local operation | No cloud service, external QR processing or runtime CDN dependency |
| Appearance | Home Assistant-inspired interface with system light/dark mode |

## Installation

### Requirements

- Home Assistant installation with Supervisor and support for installing apps (for example Home Assistant OS).
- A supported architecture: amd64 or aarch64.
- Matter devices registered in Home Assistant for association with saved codes.
- HTTPS for browser camera access.
- Internet access during image build to acquire dependencies; not required during normal operation.

### Install the app

1. Open **Settings → Apps → App Store** (called Add-ons / Add-on Store in older versions).
2. Open the three-dot menu and select **Repositories**.
3. Add this repository:

   ```text
   https://github.com/ricobach/HA-Matter-Vault
   ```

4. Select **Matter Vault**, then **Install**.
5. Start the app and enable **Show in sidebar**, if needed.
6. Open Matter Vault using **Open web UI** or the sidebar.

To update, refresh the app store repository information and install the available Matter Vault update. Existing records are stored in the persistent app data directory.

## Registering devices

### Live camera

1. Open Matter Vault, including through the Home Assistant Companion app on a compatible phone.
2. Select **Scan QR code** and grant camera permission.
3. Point the camera at the original Matter commissioning QR code.
4. When a Matter payload is detected, the QR outline is highlighted briefly and the camera stops.
5. Choose the corresponding Home Assistant device from the area-grouped list.
6. Select **Save and scan next**.

Already registered devices are excluded from the registration selector. Camera-based registration reopens the scanner after saving.

### Scan from photo

Select **Scan from photo** and choose an existing photograph. The app attempts decoding at several scales and with overlapping crops and image enhancements. Select the corresponding device and save the result.

Photographs are processed in the browser. The image itself is not uploaded to the backend or stored by Matter Vault. Only the extracted commissioning payload and device association are saved. The photo size limit is 32 MiB. Image format support depends on the browser; JPEG and PNG are useful fallbacks for unsupported HEIC files.

### Manual payload entry

Select **Enter MT: payload**, paste the complete QR text beginning with `MT:`, and select **Use payload**. The backend validates the payload before allowing registration.

This is not an entry field for the numerical pairing code. A numerical manual pairing code does not contain all the information necessary to reconstruct the original QR payload.

## Recovering a commissioning code

Find the device using the area list or search field and select **Show QR**. The row expands inline to display:

- A regenerated Matter QR code using the original stored `MT:` string.
- The derived manual pairing code. Standard 11-digit codes are displayed as `0000-000-0000`; extended 21-digit codes are also supported.
- A **Copy code** button that copies the numeric code without formatting separators.

Select **Hide QR** to collapse the row. Opening another device closes the previously expanded code.

The regenerated QR image may look different from the printed original, but encodes the same payload. Keep both forms of the commissioning credential private.

A saved code does not bypass Matter commissioning requirements. The device must be in an appropriate commissioning state, and the original code must still be valid for that device.

## Device identity and lifecycle

Matter Vault uses the Home Assistant device registry ID for the association and an independent UUID for each vault record.

Renaming a device or moving it to another area does not normally change its Home Assistant Device ID. Names and areas are retrieved dynamically from the registry.

If a device is removed or factory-reset and recommissioned, its Home Assistant Device ID may change. Matter Vault retains the old saved credential and displays missing associations under **Unlinked devices**. If the Home Assistant registry is unavailable, saved records remain accessible.

Automatic reassociation and a manual reassociation interface are not yet implemented. Matching devices during registration is a user decision, not an automatic identity verification process.

## Improved QR recognition

Version 0.1.9 improves both live and photo scanning using the locally bundled jsQR decoder:

- Requests HD camera resolution (1920 × 1080), with fallback for unsupported constraints.
- Cycles through seven live decoding strategies, including full-frame and central-crop analysis.
- Uses grayscale conversion, percentile-based contrast stretching and thresholding to improve light-gray or low-contrast labels.
- Attempts multiple resolutions, image scaling and inverted QR patterns.
- Performs up to 35 photo decoding passes using overlapping regions and different processing strategies.
- Exposes zoom and flashlight controls only when the camera reports the corresponding capability.
- Requests continuous autofocus where supported.

The enhanced processing has helped with a previously unreadable low-contrast QR code in the developer's Home Assistant environment. Recognition is not guaranteed for every label or camera.

### Troubleshooting

| Problem | Suggested action |
| --- | --- |
| Camera does not start | Use HTTPS, check camera permissions and try opening Home Assistant in Safari |
| Gray or faded QR code | Hold the camera steady, improve lighting, allow several decoding passes or use a close-up photograph |
| Small QR code | Move closer while maintaining focus, use zoom if supported, or crop a photograph |
| Glare or reflections | Change the camera angle or use indirect light |
| Zoom or flashlight missing | The camera/browser may not expose these capabilities |
| Photo cannot be opened | Try JPEG or PNG and keep the file below 32 MiB |
| QR detected but save fails | Confirm it is an original Matter QR payload; review the validation error |
| Device missing from selector | Refresh the registry and check whether it is already registered |
| Unable to scan at all | Use another trusted QR reader to obtain the original `MT:` string, then use manual payload entry |

## Backup and restore

Open **Backup & restore** at the bottom of the interface.

### Export

| Format | Use |
| --- | --- |
| Plain JSON | Human-readable backup, migration or inspection. Contains unencrypted commissioning credentials. |
| Password-encrypted JSON | Portable encrypted backup. Requires a password of at least 12 characters. |

Exports include saved record UUIDs, Home Assistant Device IDs, last-known device names and original Matter QR payloads. They do not include the full Home Assistant device registry or the local vault encryption key.

Encrypted exports use AES-256-GCM with a key derived from the chosen password using scrypt (N=131072, r=8, p=1), a random 16-byte salt and a random 12-byte nonce. A backup can be restored on another Matter Vault installation without the source installation's key.

Keep the password separately and protect plaintext exports. If the encrypted backup password is lost, the backup cannot be decrypted by Matter Vault.

### Import and merge

1. Select **Import / merge backup** and choose the JSON file.
2. Enter the password if the file is encrypted.
3. Select **Preview merge** to validate the file and review the counts.
4. Select **Merge records** to import new records.

| Situation | Result |
| --- | --- |
| New record | Added |
| Same device ID and exact QR payload, even if name differs | Duplicate skipped |
| Conflicting record UUID or device ID | Conflict reported; existing record preserved |
| Same payload on distinct device IDs | Both records may be retained |
| Device ID not present in the destination registry | Record imported and displayed as unlinked |
| Invalid record, unsupported format or incorrect password | Import rejected |

The merge runs in a database transaction and does not delete or overwrite existing records. Preview does not modify the database. The actual merge reevaluates conflicts against the current database.

Backups use a versioned JSON format with a maximum size of 16 MiB and 10,000 records. Imported credentials are encrypted with the destination installation's local key. Test restoration before relying on a backup as your only recovery method.

## Security and privacy

### Local storage

Matter Vault stores its persistent data in:

```text
/data/
├── vault.sqlite
└── vault.key
```

At startup, a random 256-bit key is generated if the key file does not exist. The key is created with permissions `0600`. Each stored commissioning payload uses AES-256-GCM with a random 12-byte nonce and the record UUID as authenticated associated data.

The SQLite database itself is not fully encrypted: device names, registry IDs and internal UUIDs remain plaintext. The commissioning payload is encrypted at the application level.

The key is stored beside the database. Encryption protects against exposure of the database alone, not compromise of the entire data directory, running app or a backup containing both files. Preserve both files when taking a filesystem-level backup; loss of the key makes the saved ciphertext unrecoverable.

### Access and offline operation

- The app is designed for Supervisor ingress; no separate host port is published.
- The sidebar is configured for administrators. Independent backend verification of ingress user privileges remains a security release blocker.
- State-changing and backup POST requests use a CSRF token.
- Sensitive application responses are marked `Cache-Control: no-store`.
- QR decoding runs locally in the browser; QR generation and backup cryptography run locally in the app.
- The Docker build downloads pinned jsQR 1.4.0 and its license. The running app serves that copy locally.
- No runtime CDN, external QR service or cloud account is required. GitHub documentation badges are external README assets, not application dependencies.

Use the current experimental app only in a trusted Home Assistant environment. Commissioning codes are sensitive credentials, even when their practical use depends on the device's commissioning state.

## Architecture

```text
Home Assistant / Companion app
           │ HTTPS / ingress
           ▼
Matter Vault web interface
  Local jsQR + camera / photo / manual input
           │
           ▼
FastAPI backend ─── Home Assistant WebSocket API
           │        (device and area registries)
           ▼
SQLite + AES-256-GCM
           │
           └── Portable JSON backup / merge
```

The backend uses Python, FastAPI, Uvicorn, websockets, cryptography and qrcode. The frontend uses local HTML, CSS and JavaScript with jsQR. The project is packaged as a Home Assistant app for amd64 and aarch64.

## Development and testing

From the repository root, install the app's Python dependencies in a virtual environment and run:

```bash
python -m pip install -r matter_vault/requirements.txt
python -m unittest discover -s matter_vault/tests -v
```

Unit tests cover manual pairing-code generation and backup round trips, validation, duplicate detection and conflict handling. Full automated Home Assistant integration and browser/device testing remain outstanding.

## Project status

**Current version: 0.1.9 — experimental.**

The app, scanner and improved QR recognition have been exercised in the developer's Home Assistant environment. Compatibility across all browsers, camera hardware and installations has not been established.

Current limitations and planned improvements:

- Automatic and manual reassociation of unlinked records.
- Persistent serial number metadata and improved matching.
- Full optional Matter TLV validation and multi-device QR support.
- Independent server-side administrator authorization verification.
- Broader automated integration, security and browser testing.
- Additional QR decoding engines if needed.

Keep your original commissioning labels or a verified independent backup until you have tested your recovery workflow.

## Acknowledgments

- [Home Assistant](https://www.home-assistant.io/)
- [jsQR](https://github.com/cozmo/jsQR) — QR decoding
- [python-qrcode](https://github.com/lincolnloop/python-qrcode) — QR generation
- [Project CHIP / connectedhomeip](https://github.com/project-chip/connectedhomeip) — Matter reference implementation
