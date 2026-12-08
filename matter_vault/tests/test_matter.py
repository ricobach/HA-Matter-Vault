import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"app"))
from matter import manual_code, ALPHABET

def encode(pin, disc, flow=0, vid=0xfff1, pid=0x8000):
    raw=((vid<<3)|(pid<<19)|(flow<<35)|(2<<37)|(disc<<45)|(pin<<57)).to_bytes(11,"little")
    out="MT:"
    for i in range(0,len(raw),3):
        part=raw[i:i+3];v=int.from_bytes(part,"little")
        for _ in range({1:2,2:4,3:5}[len(part)]):
            out+=ALPHABET[v%38];v//=38
    return out

class TestManual(unittest.TestCase):
    def test_reference(self):
        self.assertEqual(manual_code(encode(20202021,3840)), "34970112332")
    def test_extended(self):
        code=manual_code(encode(20202021,3840,2))
        self.assertEqual(len(code),21)
        self.assertEqual(code[:20],"74970112336552132768")
    def test_leading_zero(self):
        self.assertTrue(manual_code(encode(20202021,0)).startswith("0"))
