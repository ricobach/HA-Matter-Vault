FROM python:3.12-slim AS runtime
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app/ .
RUN python -c "import urllib.request; urllib.request.urlretrieve('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js','static/jsQR.js'); urllib.request.urlretrieve('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/LICENSE','static/LICENSE-jsQR')"
CMD ["uvicorn","main:app","--host","0.0.0.0","--port","8099","--no-access-log"]
