"""Endpoint POST /api/simular (función serverless de Vercel)."""
import json
import math
import os
import sys
import time
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(__file__))
from _montecarlo import SimuladorMontecarlo, crear_funcion  # noqa: E402

MAX_REPLICAS = 50_000


def procesar(datos):
    """Recibe los parámetros de entrada y regresa los parámetros de salida."""
    inicio = time.perf_counter()
    funcion = crear_funcion(datos["funcion"], datos.get("parametros", {}))
    a, b = float(datos["a"]), float(datos["b"])
    replicas = int(datos["replicas"])
    if not 1 <= replicas <= MAX_REPLICAS:
        raise ValueError(f"Las réplicas deben estar entre 1 y {MAX_REPLICAS:,}.")
    semilla = datos.get("semilla")

    sim = SimuladorMontecarlo(funcion, a, b, replicas, semilla)
    r = sim.simular()
    exacta = funcion.integral_exacta(a, b)
    if abs(exacta) < 1e-10:  # p. ej. sen en [0, 2π]: limpia el ruido de punto flotante
        exacta = 0.0
    curva_x = [a + (b - a) * i / 299 for i in range(300)]

    salida = {
        "funcion": funcion.nombre,
        "formula": funcion.formula(),
        "a": a, "b": b, "replicas": replicas, "semilla": semilla,
        # 7 cifras significativas bastan para mostrar y descargar la muestra
        "x": [float(f"{v:.7g}") for v in r["x"]],
        "alturas": [float(f"{v:.7g}") for v in r["alturas"]],
        "areas": [float(f"{v:.7g}") for v in r["areas"]],
        "estimacion": r["estimacion"],
        "exacta": exacta,
        "error_absoluto": abs(r["estimacion"] - exacta),
        "error_relativo": abs(r["estimacion"] - exacta) / abs(exacta) if exacta else None,
        "error_estandar": r["error_estandar"],
        "ic95": r["ic95"],
        "trayectoria": sim.trayectoria(r["areas"]),
        "convergencia": sim.estudio_convergencia(),
        "curva": [[x, funcion.evaluar(x)] for x in curva_x],
    }
    salida["segundos"] = time.perf_counter() - inicio
    if not math.isfinite(r["estimacion"]) or not math.isfinite(exacta):
        raise ValueError("La función crece demasiado en ese intervalo; reduce los parámetros o el intervalo.")
    return salida


def responder(cuerpo):
    """Regresa (status, dict). Compartido por Vercel y el servidor local."""
    try:
        return 200, procesar(json.loads(cuerpo or b"{}"))
    except OverflowError:
        return 400, {"error": "La función crece demasiado en ese intervalo; reduce los parámetros o el intervalo."}
    except (ValueError, KeyError, TypeError) as e:
        return 400, {"error": str(e) or "Parámetros inválidos."}


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        largo = int(self.headers.get("Content-Length", 0))
        status, datos = responder(self.rfile.read(largo))
        cuerpo = json.dumps(datos, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)
