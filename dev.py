"""Servidor local: sirve el front y /api/simular igual que en Vercel.

    python3 dev.py   ->  http://localhost:8000
"""
import importlib.util
import json
import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

RAIZ = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("simular", os.path.join(RAIZ, "api", "simular.py"))
simular = importlib.util.module_from_spec(spec)
spec.loader.exec_module(simular)


class Dev(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=RAIZ, **kwargs)

    def do_POST(self):
        if self.path != "/api/simular":
            return self.send_error(404)
        largo = int(self.headers.get("Content-Length", 0))
        status, datos = simular.responder(self.rfile.read(largo))
        cuerpo = json.dumps(datos, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)


if __name__ == "__main__":
    puerto = int(os.environ.get("PORT", 8000))
    print(f"http://localhost:{puerto}")
    ThreadingHTTPServer(("", puerto), Dev).serve_forever()
