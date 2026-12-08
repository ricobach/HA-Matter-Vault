"""Portable, versioned Matter Vault backups. Never export the local key."""
import base64
import json
import os
import uuid
from datetime import datetime, timezone
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from cryptography.exceptions import InvalidTag
from matter import parse

LIMIT = 16 * 1024 * 1024
MAX_RECORDS = 10000
AAD = b"matter-vault-backup-v1"
PLAIN = "matter-vault"
ENCRYPTED = "matter-vault-encrypted"

class BackupError(ValueError):
    pass

def encode64(value):
    return base64.b64encode(value).decode("ascii")

def decode64(value):
    return base64.b64decode(value, validate=True)

def key(password, salt):
    if not isinstance(password, str) or not 1 <= len(password) <= 1024:
        raise BackupError("Enter the backup password")
    return Scrypt(salt=salt, length=32, n=2**17, r=8, p=1).derive(password.encode())

def dump(obj):
    return json.dumps(obj, ensure_ascii=True, indent=2).encode("utf-8")

def export_backup(records, password=None):
    if len(records) > MAX_RECORDS:
        raise BackupError("Too many records for this backup format")
    plain = {"format": PLAIN, "version": 1,
             "exported_at": datetime.now(timezone.utc).isoformat(),
             "records": records}
    if password is None:
        result = dump(plain)
    else:
        if len(password) < 12:
            raise BackupError("Use a password of at least 12 characters")
        salt, nonce = os.urandom(16), os.urandom(12)
        sealed = AESGCM(key(password, salt)).encrypt(nonce, dump(plain), AAD)
        result = dump({"format": ENCRYPTED, "version": 1,
                       "kdf": "scrypt-131072-8-1", "cipher": "AES-256-GCM",
                       "salt": encode64(salt), "nonce": encode64(nonce),
                       "ciphertext": encode64(sealed)})
    if len(result) > LIMIT:
        raise BackupError("Backup exceeds size limit")
    return result

def load_backup(obj, password=None):
    if not isinstance(obj, dict) or type(obj.get("version")) is not int or obj["version"] != 1:
        raise BackupError("Unsupported backup version")
    if obj.get("format") == ENCRYPTED:
        if obj.get("kdf") != "scrypt-131072-8-1" or obj.get("cipher") != "AES-256-GCM":
            raise BackupError("Unsupported encryption format")
        try:
            salt, nonce, sealed = (decode64(obj[k]) for k in ("salt","nonce","ciphertext"))
            if len(salt) != 16 or len(nonce) != 12 or len(sealed) > LIMIT:
                raise ValueError()
            obj = json.loads(AESGCM(key(password, salt)).decrypt(nonce, sealed, AAD))
        except BackupError:
            raise
        except (ValueError, KeyError, TypeError, InvalidTag):
            raise BackupError("Incorrect password or damaged encrypted backup") from None
    if not isinstance(obj, dict) or obj.get("format") != PLAIN or type(obj.get("version")) is not int or obj["version"] != 1:
        raise BackupError("Unsupported backup format")
    rows = obj.get("records")
    if not isinstance(rows, list) or len(rows) > MAX_RECORDS:
        raise BackupError("Invalid record list")
    validated = []
    for i, row in enumerate(rows, 1):
        try:
            if not isinstance(row, dict):
                raise ValueError()
            rid = str(uuid.UUID(row["id"]))
            device_id, name, payload = row["device_id"], row["name"], row["payload"]
            if not isinstance(device_id, str) or not 1 <= len(device_id) <= 128 or not device_id.isascii() or not all(c.isalnum() or c in "-_" for c in device_id):
                raise ValueError()
            if not isinstance(name, str) or not 1 <= len(name) <= 512:
                raise ValueError()
            parse(payload)
            validated.append({"id":rid,"device_id":device_id,"name":name,"payload":payload})
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError):
            raise BackupError(f"Invalid record at position {i}; no records imported") from None
    return validated

def merge(conn, cipher, records, preview=False):
    """Call within a transaction holding a SQLite write lock."""
    by_id, by_device = {}, {}
    for row in conn.execute("SELECT id,device_id,name,payload FROM vault"):
        item = dict(row)
        blob = item["payload"]
        item["payload"] = cipher.decrypt(blob[:12],blob[12:],item["id"].encode()).decode()
        by_id[item["id"]] = item
        by_device[item["device_id"]] = item
    result = {"added":0,"duplicates":0,"conflicts":0,"details":[]}
    for incoming in records:
        rid, did = incoming["id"], incoming["device_id"]
        a, b = by_id.get(rid), by_device.get(did)
        existing = a or b
        if existing:
            same = (not (a and b and a["id"] != b["id"])
                    and existing["device_id"] == did
                    and existing["payload"] == incoming["payload"])
            status = "duplicates" if same else "conflicts"
            result[status] += 1
            if not same:
                result["details"].append({"name":incoming["name"],"device_id":did,
                    "reason":"Record ID or device ID conflicts with existing record"})
            continue
        if not preview:
            nonce = os.urandom(12)
            sealed = nonce + cipher.encrypt(nonce,incoming["payload"].encode(),rid.encode())
            conn.execute("INSERT INTO vault VALUES (?,?,?,?)",(rid,did,incoming["name"],sealed))
        by_id[rid] = incoming
        by_device[did] = incoming
        result["added"] += 1
    return result
