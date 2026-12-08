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
    return {"vendor_id":(b>>3)&65535,"product_id":(b>>19)&65535,"discriminator":(b>>45)&4095}
