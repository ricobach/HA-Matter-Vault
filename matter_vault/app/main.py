import os, sqlite3, uuid, io, json, secrets, base64
from pathlib import Path
from contextlib import contextmanager
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
import websockets, qrcode
from matter import parse, PayloadError, manual_code

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
data = Path("/data")
data.mkdir(exist_ok=True)
keyfile = data / "vault.key"
if not keyfile.exists():
    fd = os.open(keyfile, os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600)
    with os.fdopen(fd,"wb") as f: f.write(os.urandom(32))
cipher = AESGCM(keyfile.read_bytes())
csrf = secrets.token_urlsafe(32)

@contextmanager
def db():
    conn = sqlite3.connect(data/"vault.sqlite")
    conn.row_factory = sqlite3.Row
    try:
        with conn: yield conn
    finally: conn.close()

with db() as c:
    c.execute("CREATE TABLE IF NOT EXISTS vault (id TEXT PRIMARY KEY, device_id TEXT UNIQUE NOT NULL, name TEXT NOT NULL, payload BLOB NOT NULL)")

@app.middleware("http")
async def protect(req, call_next):
    # Supervisor ingress is the only supported network entry point.
    if req.client.host != "172.30.32.2":
        return Response(status_code=403)
    if req.method not in ("GET","HEAD") and req.headers.get("x-vault-csrf") != csrf:
        return Response(status_code=403)
    res = await call_next(req)
    res.headers["Cache-Control"] = "no-store"
    res.headers["X-Content-Type-Options"] = "nosniff"
    res.headers["Referrer-Policy"] = "no-referrer"
    res.headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self'; object-src 'none'; base-uri 'none'"
    return res

async def devices():
    async with websockets.connect("ws://supervisor/core/websocket",open_timeout=10,close_timeout=2,max_size=16*1024*1024) as ws:
        await ws.recv()
        await ws.send(json.dumps({"type":"auth","access_token":os.environ["SUPERVISOR_TOKEN"]}))
        if json.loads(await ws.recv())["type"]!="auth_ok": raise RuntimeError("HA authentication failed")
        async def query(i,t):
            await ws.send(json.dumps({"id":i,"type":t}))
            while True:
                r=json.loads(await ws.recv())
                if r.get("id")==i:
                    if not r.get("success"): raise RuntimeError("HA registry request failed")
                    return r["result"]
        ds=await query(1,"config/device_registry/list")
        areas={a["area_id"]:a["name"] for a in await query(2,"config/area_registry/list")}
        return [{"id":d["id"],"name":d.get("name_by_user") or d.get("name") or d["id"],"area":areas.get(d.get("area_id"),"Unassigned"),"model":d.get("model"),"serial":d.get("serial_number")} for d in ds if any(i[0]=="matter" for i in d.get("identifiers",[]))]

@app.get("/")
def index(): return FileResponse("static/index.html")

@app.get("/api/state")
async def state():
    with db() as c: records=[dict(r) for r in c.execute("SELECT id,device_id,name FROM vault")]
    try: ds=await devices(); error=None
    except Exception: ds=[]; error="Home Assistant registry unavailable"
    return {"csrf":csrf,"devices":ds,"records":records,"error":error}

@app.post("/api/save")
async def save(req:Request):
    try:
        body=await req.json()
        payload=body["payload"]; device_id=body["device_id"]
        parse(payload)
    except PayloadError as exc:
        raise HTTPException(400,str(exc)) from None
    except (ValueError,TypeError,KeyError,OverflowError,AttributeError):
        raise HTTPException(400,"Invalid Matter payload")
    ds=await devices()
    d=next((d for d in ds if d["id"]==device_id),None)
    if not d: raise HTTPException(404,"Device unavailable")
    rid=str(uuid.uuid4()); nonce=os.urandom(12)
    encrypted=nonce+cipher.encrypt(nonce,payload.encode(),rid.encode())
    try:
        with db() as c: c.execute("INSERT INTO vault VALUES (?,?,?,?)",(rid,device_id,d["name"],encrypted))
    except sqlite3.IntegrityError: raise HTTPException(409,"Device already registered")
    return {"id":rid}

@app.get("/api/manual/{rid}")
def manual(rid:str):
    with db() as c: r=c.execute("SELECT payload FROM vault WHERE id=?",(rid,)).fetchone()
    if not r: raise HTTPException(404)
    p=r["payload"]
    payload=cipher.decrypt(p[:12],p[12:],rid.encode()).decode()
    try:
        return {"code":manual_code(payload)}
    except PayloadError:
        raise HTTPException(422,"Manual pairing code unavailable") from None

@app.get("/api/qr/{rid}")
def qr(rid:str):
    with db() as c: r=c.execute("SELECT payload FROM vault WHERE id=?",(rid,)).fetchone()
    if not r: raise HTTPException(404)
    p=r["payload"]; payload=cipher.decrypt(p[:12],p[12:],rid.encode()).decode()
    buf=io.BytesIO(); qrcode.make(payload).save(buf,format="PNG")
    return Response(buf.getvalue(),media_type="image/png")

app.mount("/static",StaticFiles(directory="static"),name="static")
