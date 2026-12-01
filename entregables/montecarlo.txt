"""
Integración por Monte Carlo (método del valor medio).

    ∫_a^b f(x) dx  ≈  (b - a) · (1/N) · Σ f(x_i),   x_i ~ U(a, b)

Clases:
    Funcion          -> base: evaluar(x), integral_exacta(a, b), formula()
    Polinomio        -> f(x) = a0 + a1·x + ... + an·x^n
    Exponencial      -> f(x) = a^(b·x)
    Trigonometrica   -> f(x) = a1·sen(b1·x) + a2·cos(b2·x)
    SimuladorMontecarlo -> genera las réplicas y calcula la estimación
"""
import math
import random


# ---------------------------------------------------------------- funciones
class Funcion:
    nombre = "Función"

    def evaluar(self, x):
        raise NotImplementedError

    def integral_exacta(self, a, b):
        """Valor analítico, sólo para comparar contra la simulación."""
        raise NotImplementedError

    def formula(self):
        raise NotImplementedError


class Polinomio(Funcion):
    nombre = "Polinomio"

    def __init__(self, coeficientes):
        # coeficientes[i] multiplica a x^i
        self.coeficientes = [float(c) for c in coeficientes]

    def evaluar(self, x):
        resultado = 0.0
        for i, c in enumerate(self.coeficientes):
            resultado += c * x ** i
        return resultado

    def integral_exacta(self, a, b):
        return sum(c / (i + 1) * (b ** (i + 1) - a ** (i + 1))
                   for i, c in enumerate(self.coeficientes))

    def formula(self):
        terminos = [f"{c:g}" + ("" if i == 0 else "x" if i == 1 else f"x^{i}")
                    for i, c in enumerate(self.coeficientes) if c != 0]
        return "f(x) = " + (" + ".join(terminos) or "0").replace("+ -", "− ")


class Exponencial(Funcion):
    nombre = "Exponencial"

    def __init__(self, a, b):
        if a <= 0:
            raise ValueError("La base a debe ser mayor que 0.")
        self.a, self.b = float(a), float(b)
        self.k = self.b * math.log(self.a)  # a^(bx) = e^(kx)

    def evaluar(self, x):
        return math.exp(self.k * x)

    def integral_exacta(self, a, b):
        if self.k == 0:
            return b - a
        return (math.exp(self.k * b) - math.exp(self.k * a)) / self.k

    def formula(self):
        return f"f(x) = {self.a:g}^({self.b:g}x)"


class Trigonometrica(Funcion):
    nombre = "Trigonométrica"

    def __init__(self, a1, b1, a2, b2):
        self.a1, self.b1, self.a2, self.b2 = map(float, (a1, b1, a2, b2))

    def evaluar(self, x):
        return self.a1 * math.sin(self.b1 * x) + self.a2 * math.cos(self.b2 * x)

    def integral_exacta(self, a, b):
        seno = 0.0 if self.b1 == 0 else self.a1 * (math.cos(self.b1 * a) - math.cos(self.b1 * b)) / self.b1
        coseno = self.a2 * (b - a) if self.b2 == 0 else self.a2 * (math.sin(self.b2 * b) - math.sin(self.b2 * a)) / self.b2
        return seno + coseno

    def formula(self):
        return f"f(x) = {self.a1:g}·sen({self.b1:g}x) + {self.a2:g}·cos({self.b2:g}x)"


# --------------------------------------------------------------- simulación
class SimuladorMontecarlo:
    def __init__(self, funcion, a, b, replicas, semilla=None):
        if b <= a:
            raise ValueError("El intervalo debe cumplir a < b.")
        if replicas < 1:
            raise ValueError("Se necesita al menos una réplica.")
        self.funcion = funcion
        self.a, self.b = float(a), float(b)
        self.replicas = int(replicas)
        self.semilla = semilla

    def simular(self):
        """Genera x_i ~ U(a, b), sus alturas f(x_i) y áreas (b - a)·f(x_i)."""
        rng = random.Random(self.semilla)
        ancho = self.b - self.a
        valores_x, alturas, areas = [], [], []
        for _ in range(self.replicas):
            x = rng.uniform(self.a, self.b)
            y = self.funcion.evaluar(x)
            valores_x.append(x)
            alturas.append(y)
            areas.append(y * ancho)

        n = self.replicas
        estimacion = sum(areas) / n
        varianza = sum((A - estimacion) ** 2 for A in areas) / (n - 1) if n > 1 else 0.0
        error_estandar = math.sqrt(varianza / n)
        return {
            "x": valores_x,
            "alturas": alturas,
            "areas": areas,
            "estimacion": estimacion,
            "error_estandar": error_estandar,
            "ic95": [estimacion - 1.96 * error_estandar, estimacion + 1.96 * error_estandar],
        }

    def trayectoria(self, areas, puntos=300):
        """Estimación acumulada después de n réplicas (para ver convergencia)."""
        n = len(areas)
        marcas = sorted({max(1, round(n ** (k / (puntos - 1)))) for k in range(puntos)})
        salida, suma, suma2, j = [], 0.0, 0.0, 0
        for i, A in enumerate(areas, start=1):
            suma += A
            suma2 += A * A
            if j < len(marcas) and i == marcas[j]:
                media = suma / i
                var = max(suma2 / i - media * media, 0.0) * i / (i - 1) if i > 1 else 0.0
                salida.append([i, media, 1.96 * math.sqrt(var / i)])
                j += 1
        return salida

    def estudio_convergencia(self, tamanos=(10, 100, 1000, 10000, 100000)):
        """Repite la simulación con distintos N para ver cómo cae el error."""
        exacta = self.funcion.integral_exacta(self.a, self.b)
        filas = []
        for n in tamanos:
            r = SimuladorMontecarlo(self.funcion, self.a, self.b, n, self.semilla).simular()
            filas.append({
                "n": n,
                "estimacion": r["estimacion"],
                "error_absoluto": abs(r["estimacion"] - exacta),
                "error_estandar": r["error_estandar"],
            })
        return filas


def crear_funcion(tipo, p):
    if tipo == "polinomio":
        coeficientes = p.get("coeficientes") or []
        if not 1 <= len(coeficientes) <= 11:
            raise ValueError("El polinomio debe tener entre 1 y 11 coeficientes (grado 0 a 10).")
        return Polinomio(coeficientes)
    if tipo == "exponencial":
        return Exponencial(p["a"], p["b"])
    if tipo == "trigonometrica":
        return Trigonometrica(p["a1"], p["b1"], p["a2"], p["b2"])
    raise ValueError("Tipo de función desconocido.")
