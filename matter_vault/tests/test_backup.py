import os, sqlite3, sys, unittest, uuid, json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"app"))
from backup import export_backup, load_backup, merge, BackupError
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from test_matter import encode

class BackupTests(unittest.TestCase):
    def setUp(self):
        self.conn=sqlite3.connect(":memory:")
        self.conn.row_factory=sqlite3.Row
        self.conn.execute("CREATE TABLE vault (id TEXT PRIMARY KEY, device_id TEXT UNIQUE, name TEXT, payload BLOB)")
        self.cipher=AESGCM(os.urandom(32))
        self.row=dict(id=str(uuid.uuid4()),device_id="abc123",name="Lamp",payload=encode(20202021,3840))
    def tearDown(self):
        self.conn.close()
    def test_roundtrip(self):
        for password in (None,"long-test-password"):
            data=export_backup([self.row],password)
            self.assertEqual(load_backup(json.loads(data),password),[self.row])
            if password:
                self.assertNotIn(self.row["payload"].encode(),data)
                with self.assertRaises(BackupError):
                    load_backup(json.loads(data),"wrong")
    def test_preview_merge_duplicate_conflict(self):
        self.assertEqual(merge(self.conn,self.cipher,[self.row],True)["added"],1)
        self.assertEqual(self.conn.execute("SELECT count(*) FROM vault").fetchone()[0],0)
        self.assertEqual(merge(self.conn,self.cipher,[self.row])["added"],1)
        self.assertEqual(merge(self.conn,self.cipher,[self.row])["duplicates"],1)
        changed=dict(self.row,payload=encode(20202022,3840))
        self.assertEqual(merge(self.conn,self.cipher,[changed])["conflicts"],1)
        blob=self.conn.execute("SELECT payload FROM vault").fetchone()[0]
        self.assertEqual(self.cipher.decrypt(blob[:12],blob[12:],self.row["id"].encode()).decode(),self.row["payload"])
    def test_invalid(self):
        with self.assertRaises(BackupError):
            load_backup({"format":"matter-vault","version":1,"records":[dict(self.row,payload="bad")]})
    def test_same_payload_different_device(self):
        other=dict(self.row,id=str(uuid.uuid4()),device_id="abc456")
        self.assertEqual(merge(self.conn,self.cipher,[self.row,other])["added"],2)
