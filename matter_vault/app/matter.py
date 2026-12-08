ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-."

def parse(payload):
    if not payload.startswith("MT:") or not 19 <= len(payload) <= 1024:
        raise ValueError("Invalid Matter payload")
    s = payload[3:]
    raw = bytearray()
    while s:
        n = min(5, len(s))
        if n not in (2, 4, 5):
            raise ValueError("Invalid Base38 length")
        v = sum(ALPHABET.index(c) * 38**i for i, c in enumerate(s[:n]))
        raw.extend(v.to_bytes({2:1,4:2,5:3}[n], "little"))
        s = s[n:]
    if len(raw) < 11:
        raise ValueError("Incomplete payload")
    b = int.from_bytes(raw[:11], "little")
    pin = (b >> 45) & ((1<<27)-1)
    if b & 7 or b >> 84 or not 1 <= pin <= 99999998 or pin in {11111111*i for i in range(1,10)} | {12345678,87654321}:
        raise ValueError("Unsupported or invalid setup payload")
    return {"vendor_id":(b>>3)&65535,"product_id":(b>>19)&65535,"discriminator":(b>>33)&4095}
