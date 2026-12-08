ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-."

class PayloadError(ValueError):
    pass

def parse(payload):
    if not isinstance(payload, str) or not payload.startswith("MT:") or not 22 <= len(payload) <= 1024:
        raise PayloadError("Invalid Matter QR prefix or length")
    s = payload[3:]
    if "*" in s:
        raise PayloadError("Multi-device QR code: scan the individual device label instead")
    raw = bytearray()
    while s:
        n = min(5, len(s))
        if n not in (2, 4, 5):
            raise PayloadError("Invalid Base38 length")
        try:
            v = sum(ALPHABET.index(c) * 38**i for i, c in enumerate(s[:n]))
            raw.extend(v.to_bytes({2:1,4:2,5:3}[n], "little"))
        except (ValueError, OverflowError):
            raise PayloadError("Invalid Base38 encoding") from None
        s = s[n:]
    if len(raw) < 11:
        raise PayloadError("Incomplete Matter payload")
    b = int.from_bytes(raw[:11], "little")
    # Version 3, vendor 16, product 16, flow 2, discovery 8,
    # discriminator 12, setup PIN 27, padding 4.
    pin = (b >> 57) & ((1<<27)-1)
    if b & 7:
        raise PayloadError("Unsupported Matter payload version")
    if b >> 84:
        raise PayloadError("Invalid Matter payload padding")
    if not 1 <= pin <= 99999998 or pin in {11111111*i for i in range(1,10)} | {12345678,87654321}:
        raise PayloadError("Invalid Matter setup passcode")
    return {"pin":pin,"flow":(b>>35)&3,"vendor_id":(b>>3)&65535,"product_id":(b>>19)&65535,"discriminator":(b>>45)&4095}

# Decimal Verhoeff checksum (Matter manual setup codes).
_D = ((0,1,2,3,4,5,6,7,8,9),(1,2,3,4,0,6,7,8,9,5),(2,3,4,0,1,7,8,9,5,6),(3,4,0,1,2,8,9,5,6,7),(4,0,1,2,3,9,5,6,7,8),(5,9,8,7,6,0,4,3,2,1),(6,5,9,8,7,1,0,4,3,2),(7,6,5,9,8,2,1,0,4,3),(8,7,6,5,9,3,2,1,0,4),(9,8,7,6,5,4,3,2,1,0))
_P = ((0,1,2,3,4,5,6,7,8,9),(1,5,7,6,2,8,3,0,9,4),(5,8,0,3,7,9,6,1,4,2),(8,9,1,6,0,4,3,5,2,7),(9,4,5,3,1,2,6,8,7,0),(4,2,8,6,5,7,3,9,0,1),(2,7,9,3,8,0,6,4,1,5),(7,0,4,6,9,1,3,2,5,8))
_INV = (0,4,3,2,1,5,6,7,8,9)

def manual_code(payload):
    p = parse(payload)
    if p["flow"] == 3:
        raise PayloadError("Unsupported commissioning flow")
    extended = p["flow"] != 0
    short = p["discriminator"] >> 8
    pin = p["pin"]
    digits = f'{(short >> 2) | (4 if extended else 0)}{((short & 3) << 14) | (pin & 16383):05d}{pin >> 14:04d}'
    if extended:
        digits += f'{p["vendor_id"]:05d}{p["product_id"]:05d}'
    c = 0
    for i, digit in enumerate(reversed(digits), 1):
        c = _D[c][_P[i % 8][int(digit)]]
    return digits + str(_INV[c])
