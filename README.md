# Integral Monte Carlo

Simulador web para estimar el área bajo la curva con el método Monte Carlo (valor medio) para tres familias de funciones:

- Polinomio de grado n: `f(x) = a0 + a1·x + … + an·xⁿ`
- Exponencial: `f(x) = a^(b·x)`
- Trigonométrica: `f(x) = a1·sen(b1·x) + a2·cos(b2·x)`

**Entradas:** parámetros de la función, intervalo [a, b], réplicas (N) y semilla.
**Salidas:** valores aleatorios xᵢ, alturas f(xᵢ), áreas (b − a)·f(xᵢ), estimación de la integral, valor exacto, IC 95% y estudio de convergencia (N = 10 … 100,000).

## Estructura

| Archivo | Qué hace |
| --- | --- |
| `api/_montecarlo.py` | Clases `Funcion`, `Polinomio`, `Exponencial`, `Trigonometrica`, `SimuladorMontecarlo` |
| `api/simular.py` | Función serverless `POST /api/simular` (Vercel, Python) |
| `index.html`, `style.css`, `app.js` | Interfaz: formulario, vista previa, gráficas y reporte |
| `entregables/*.txt` | Copia del código en .txt para subirla |
| `dev.py` | Servidor local que imita a Vercel |

## Correr localmente

```sh
python3 dev.py
```

Abre http://localhost:8000. Sólo usa la biblioteca estándar de Python.

## Publicar en Vercel

Sube la carpeta a un repo de GitHub e impórtalo en Vercel (sin framework, sin build). Vercel detecta `api/simular.py` como función de Python y sirve el resto como estático.
