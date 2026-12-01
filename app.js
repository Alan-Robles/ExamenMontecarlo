const $ = (id) => document.getElementById(id);
const form = $('form');
const root = document.documentElement;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
const integer = new Intl.NumberFormat('es-MX');
const MAX_N = 50000;
const PI = Math.PI;
let tipo = 'polinomio', result = null, chart = 'muestras', rowsShown = 0, frame, busy = false;

/* ================================================================ utilidades */
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
function fmt(v, d = 4) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e7 || a < 1e-4)) {
    const [m, e] = v.toExponential(3).split('e');
    return `${m}×10${String(Number(e)).replace(/./g, (c) => SUP[c] ?? c)}`;
  }
  return v.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });
}
const num = (v) => v.toLocaleString('es-MX', { maximumFractionDigits: 6 });
function limit(v) {
  const k = v / PI;
  if (v !== 0 && Math.abs(k - Math.round(k)) < 1e-9 && Math.abs(k) <= 8) {
    const r = Math.round(k);
    return (r < 0 ? '−' : '') + (Math.abs(r) === 1 ? '' : Math.abs(r)) + 'π';
  }
  if (v !== 0 && Math.abs(2 * k - Math.round(2 * k)) < 1e-9 && Math.abs(k) <= 8) return `${v < 0 ? '−' : ''}${Math.abs(Math.round(2 * k))}π/2`.replace(/^(−?)1π/, '$1π');
  return num(v).replace('-', '−');
}
const plain = (html) => html.replace(/<sup>(.*?)<\/sup>/g, '^($1)').replace(/<[^>]+>/g, '');
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
};
let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}
function flash(...ids) {
  for (const id of ids) { const el = $(id); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
}
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); toast(done); } catch { toast('No se pudo copiar; tu navegador bloqueó el portapapeles.'); }
}

/* colores leídos de los tokens CSS para que las gráficas sigan el tema */
let C = {};
function readColors() {
  const s = getComputedStyle(root), v = (n) => s.getPropertyValue(n).trim();
  C = { accent: v('--accent'), ink: v('--ink'), muted: v('--muted'), exact: v('--exact'), grid: v('--grid'), axis: v('--axis'), bg: v('--plot-bg') };
}
function alpha(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h, 16);
  return `rgba(${n >> 16 & 255}, ${n >> 8 & 255}, ${n & 255}, ${a})`;
}

/* ================================================================ tema */
const isDark = () => root.dataset.theme ? root.dataset.theme === 'dark' : darkQuery.matches;
function syncThemeButton() {
  $('theme').setAttribute('aria-label', isDark() ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro');
  if (!root.dataset.theme) root.dataset.theme = isDark() ? 'dark' : 'light';
}
const savedTheme = () => { try { return localStorage.getItem('tema'); } catch { return null; } };
$('theme').onclick = () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('tema', root.dataset.theme); } catch { /* sin almacenamiento */ }
  syncThemeButton();
  redrawAll();
};
darkQuery.addEventListener('change', () => { if (!savedTheme()) { delete root.dataset.theme; syncThemeButton(); redrawAll(); } });

/* ================================================================ ilustración del hero */
function heroArt() {
  const svg = $('hero-art');
  const W = 440, H = 280, L = 40, R = 420, T = 30, B = 240;
  const f = (t) => 0.5 + 0.28 * Math.sin(2 * PI * 0.85 * t + 0.4) + 0.3 * t;
  const X = (t) => L + t * (R - L), Y = (y) => B - y * (B - T) / 1.15;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const curve = Array.from({ length: 81 }, (_, k) => `${X(k / 80).toFixed(1)},${Y(f(k / 80)).toFixed(1)}`).join(' ');
  const samples = Array.from({ length: 28 }, () => rnd());
  const mean = samples.reduce((s, t) => s + f(t), 0) / samples.length;
  const grid = [0.25, 0.5, 0.75, 1].map((g) => `<line class="art-grid" x1="${L}" x2="${R}" y1="${Y(g)}" y2="${Y(g)}"/>`).join('');
  svg.innerHTML = `${grid}
    <polygon class="art-fill" points="${X(0)},${B} ${curve} ${X(1)},${B}"/>
    ${samples.map((t, k) => `<line class="art-sample" x1="${X(t)}" x2="${X(t)}" y1="${B}" y2="${Y(f(t))}" stroke-width="1.5"><animate attributeName="y2" from="${B}" to="${Y(f(t))}" dur=".6s" begin="${0.3 + k * 0.03}s" fill="freeze"/></line>`).join('')}
    ${samples.map((t, k) => `<circle class="art-dot" cx="${X(t)}" cy="${Y(f(t))}" r="3" opacity="0"><animate attributeName="opacity" from="0" to="1" dur=".3s" begin="${0.6 + k * 0.03}s" fill="freeze"/></circle>`).join('')}
    <polyline class="art-curve" points="${curve}" fill="none" stroke-width="2.5" stroke-linejoin="round"/>
    <line class="art-mean" x1="${L}" x2="${R}" y1="${Y(mean)}" y2="${Y(mean)}" stroke-width="2" stroke-dasharray="6 5"/>
    <text x="${R - 4}" y="${Y(mean) - 8}" text-anchor="end">ȳ · (b − a) ≈ ∫ f</text>
    <line class="art-axis" x1="${L}" x2="${R}" y1="${B}" y2="${B}"/>
    <text x="${L}" y="${B + 20}">a</text><text x="${R}" y="${B + 20}" text-anchor="end">b</text>
    <text x="${L + 6}" y="${T - 8}">f(x)</text>`;
  if (motion.matches) svg.querySelectorAll('animate').forEach((a) => a.remove()), svg.querySelectorAll('.art-dot').forEach((c) => c.setAttribute('opacity', 1));
}

/* ================================================================ entradas */
function coefInputs(values) {
  const n = Math.max(0, Math.min(10, Math.round(Number($('grado').value) || 0)));
  const box = $('coefs');
  const old = values ?? [...box.querySelectorAll('input')].map((i) => i.value);
  const defaults = ['1', '2', '3'];
  box.innerHTML = '';
  for (let i = 0; i <= n; i++) {
    const label = document.createElement('label');
    label.innerHTML = `<span>a<sub>${i}</sub>${i ? ` · x${i > 1 ? `<sup>${i}</sup>` : ''}` : ''}</span><input type="number" step="any" data-coef="${i}" aria-label="Coeficiente a${i}">`;
    label.querySelector('input').value = old[i] ?? (values ? '0' : defaults[i] ?? '0');
    box.append(label);
  }
  $('grado-menos').disabled = n <= 0;
  $('grado-mas').disabled = n >= 10;
}
function setDegree(n) {
  $('grado').value = Math.max(0, Math.min(10, n));
  coefInputs();
  refresh();
}
$('grado-menos').onclick = () => setDegree(Number($('grado').value) - 1);
$('grado-mas').onclick = () => setDegree(Number($('grado').value) + 1);
$('grado').addEventListener('input', () => { coefInputs(); });

function readInputs() {
  const v = (id) => Number($(id).value);
  const parametros = {
    polinomio: () => ({ coeficientes: [...$('coefs').querySelectorAll('input')].map((i) => Number(i.value)) }),
    exponencial: () => ({ a: v('exp-a'), b: v('exp-b') }),
    trigonometrica: () => ({ a1: v('trig-a1'), b1: v('trig-b1'), a2: v('trig-a2'), b2: v('trig-b2') }),
  }[tipo]();
  return { funcion: tipo, parametros, a: v('lim-a'), b: v('lim-b'), replicas: v('replicas'), semilla: v('semilla') };
}

function writeInputs(i) {
  tipo = i.funcion;
  const p = i.parametros;
  if (tipo === 'polinomio') { $('grado').value = p.coeficientes.length - 1; coefInputs(p.coeficientes.map(String)); }
  if (tipo === 'exponencial') { $('exp-a').value = p.a; $('exp-b').value = p.b; }
  if (tipo === 'trigonometrica') { $('trig-a1').value = p.a1; $('trig-b1').value = p.b1; $('trig-a2').value = p.a2; $('trig-b2').value = p.b2; }
  if (i.a !== undefined) { $('lim-a').value = i.a; $('lim-b').value = i.b; }
  if (i.replicas !== undefined) $('replicas').value = i.replicas;
  if (i.semilla !== undefined) $('semilla').value = i.semilla;
  refresh();
}

/* misma función que en Python, sólo para la vista previa y los avisos */
function evaluator(i) {
  const p = i.parametros;
  if (i.funcion === 'polinomio') return (x) => p.coeficientes.reduce((s, c, k) => s + c * x ** k, 0);
  if (i.funcion === 'exponencial') return (x) => Math.exp(p.b * Math.log(p.a) * x);
  return (x) => p.a1 * Math.sin(p.b1 * x) + p.a2 * Math.cos(p.b2 * x);
}

function formula(i) {
  const p = i.parametros;
  if (i.funcion === 'polinomio') {
    const terms = p.coeficientes.map((c, k) => [c, k]).filter(([c]) => c !== 0);
    if (!terms.length) return 'f(x) = 0';
    return 'f(x) = ' + terms.map(([c, k], j) => {
      const sign = j === 0 ? (c < 0 ? '−' : '') : (c < 0 ? ' − ' : ' + ');
      const a = Math.abs(c), x = k === 0 ? '' : k === 1 ? 'x' : `x<sup>${k}</sup>`;
      return sign + (a === 1 && k ? '' : num(a)) + x;
    }).join('');
  }
  if (i.funcion === 'exponencial') {
    const base = Math.abs(p.a - Math.E) < 1e-5 ? 'e' : num(p.a);
    const e = p.b === 1 ? 'x' : p.b === -1 ? '−x' : `${num(p.b).replace('-', '−')}x`;
    return `f(x) = ${base}<sup>${e}</sup>`;
  }
  const t = (a, b, fn) => `${a === 1 ? '' : `${num(a)}·`}${fn}(${b === 1 ? '' : num(b)}x)`;
  const parts = [];
  if (p.a1 !== 0) parts.push(t(p.a1, p.b1, 'sen'));
  if (p.a2 !== 0) parts.push((parts.length ? (p.a2 < 0 ? ' − ' : ' + ') : (p.a2 < 0 ? '−' : '')) + t(Math.abs(p.a2), p.b2, 'cos'));
  return `f(x) = ${parts.join('') || '0'}`;
}

/* ---------------------------------------------------------------- ejemplos */
const E = 2.718281828459045;
const examples = {
  polinomio: [
    ['x²', { coeficientes: [0, 0, 1] }, 0, 1],
    ['1 + 2x + 3x²', { coeficientes: [1, 2, 3] }, 0, 2],
    ['x³ − 2x', { coeficientes: [0, -2, 0, 1] }, -1, 2],
  ],
  exponencial: [
    ['eˣ', { a: E, b: 1 }, 0, 1],
    ['2ˣ', { a: 2, b: 1 }, 0, 3],
    ['e⁻ˣ', { a: E, b: -1 }, 0, 5],
  ],
  trigonometrica: [
    ['sen x', { a1: 1, b1: 1, a2: 0, b2: 1 }, 0, PI],
    ['2sen x + 3cos 2x', { a1: 2, b1: 1, a2: 3, b2: 2 }, 0, 2 * PI],
    ['cos x', { a1: 0, b1: 1, a2: 1, b2: 1 }, 0, PI / 2],
  ],
};
function renderExamples() {
  $('examples').innerHTML = '<span class="examples-label">Ejemplos:</span>' + examples[tipo]
    .map(([label], k) => `<button type="button" class="example" data-example="${k}">${label}</button>`).join('');
  for (const b of $('examples').querySelectorAll('[data-example]')) b.onclick = () => {
    const [label, parametros, a, b2] = examples[tipo][b.dataset.example];
    writeInputs({ funcion: tipo, parametros, a, b: b2 });
    flash('lim-a', 'lim-b');
    toast(`Ejemplo cargado: ${label} en [${limit(a)}, ${limit(b2)}]`);
  };
}

/* ---------------------------------------------------------------- validación por campo */
function setAlert(id, alert) {
  const el = $(id);
  if (!alert) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.className = `alert${alert.type === 'error' ? ' error' : ''}`;
  el.innerHTML = `<span class="alert-text">${alert.text}</span>${alert.action ? `<button type="button" class="alert-action">${alert.action[0]}</button>` : ''}`;
  if (alert.action) el.querySelector('button').onclick = alert.action[1];
}
const empty = (el) => el.value.trim() === '' || !Number.isFinite(Number(el.value));

function swapLimits() {
  const a = $('lim-a').value;
  $('lim-a').value = $('lim-b').value;
  $('lim-b').value = a;
  $('swap').classList.toggle('spin');
  flash('lim-a', 'lim-b');
  refresh();
}
$('swap').onclick = swapLimits;

function check(i) {
  const issues = { parametros: null, intervalo: null, replicas: null };
  const mark = (el, bad) => el.setAttribute('aria-invalid', String(Boolean(bad)));
  // parámetros
  const paramInputs = [...form.querySelectorAll(`[data-params="${i.funcion}"] input:not(#grado)`)];
  let paramsEmpty = false;
  for (const el of paramInputs) { const bad = empty(el); mark(el, bad); paramsEmpty ||= bad; }
  if (paramsEmpty) issues.parametros = { type: 'error', text: 'Completa todos los parámetros de la función con números.' };
  else if (i.funcion === 'exponencial' && i.parametros.a <= 0) {
    mark($('exp-a'), true);
    issues.parametros = { type: 'error', text: 'La base a debe ser mayor que 0 para que aˣ sea real.', action: ['Usar a = e', () => { $('exp-a').value = E; flash('exp-a'); refresh(); }] };
  }
  // intervalo
  const ea = empty($('lim-a')), eb = empty($('lim-b'));
  mark($('lim-a'), ea); mark($('lim-b'), eb);
  if (ea || eb) issues.intervalo = { type: 'error', text: 'Escribe los dos límites del intervalo.' };
  else if (i.a > i.b) issues.intervalo = { type: 'warn', text: `a (${limit(i.a)}) es mayor que b (${limit(i.b)}). La integral requiere a < b.`, action: ['⇄ Intercambiar a y b', swapLimits] };
  else if (i.a === i.b) issues.intervalo = { type: 'error', text: 'El intervalo tiene ancho cero: a y b no pueden ser iguales.' };
  // función grande en el intervalo
  if (!issues.parametros && !issues.intervalo) {
    const f = evaluator(i);
    let big = 0;
    for (let k = 0; k <= 60; k++) big = Math.max(big, Math.abs(f(i.a + ((i.b - i.a) * k) / 60)));
    if (!Number.isFinite(big)) issues.parametros = { type: 'error', text: 'La función se desborda en este intervalo. Reduce el exponente o el intervalo.' };
    else if (big > 1e12) issues.parametros = { type: 'warn', text: `La función llega a ${fmt(big, 0)} en el intervalo; la simulación funciona, pero los números serán muy grandes.` };
  }
  // réplicas y semilla
  const n = i.replicas, sEl = $('semilla');
  mark($('replicas'), empty($('replicas')) || n < 1 || n > MAX_N || !Number.isInteger(n));
  mark(sEl, empty(sEl) || i.semilla < 0 || !Number.isInteger(i.semilla));
  if (empty($('replicas'))) issues.replicas = { type: 'error', text: 'Indica cuántas réplicas quieres generar.' };
  else if (n > MAX_N) issues.replicas = { type: 'warn', text: `El máximo es ${integer.format(MAX_N)} réplicas para que la respuesta sea rápida.`, action: [`Usar ${integer.format(MAX_N)}`, () => { $('replicas').value = MAX_N; flash('replicas'); refresh(); }] };
  else if (n < 1) issues.replicas = { type: 'error', text: 'Se necesita al menos 1 réplica.', action: ['Usar 1,000', () => { $('replicas').value = 1000; flash('replicas'); refresh(); }] };
  else if (!Number.isInteger(n)) issues.replicas = { type: 'warn', text: 'Las réplicas deben ser un número entero.', action: [`Redondear a ${integer.format(Math.round(n))}`, () => { $('replicas').value = Math.max(1, Math.round(n)); flash('replicas'); refresh(); }] };
  else if (empty(sEl) || i.semilla < 0 || !Number.isInteger(i.semilla)) issues.replicas = { type: 'error', text: 'La semilla debe ser un entero positivo.', action: ['Semilla aleatoria', randomSeed] };
  return issues;
}

function randomSeed() {
  $('semilla').value = Math.floor(Math.random() * 100000);
  flash('semilla');
  refresh();
}
$('dice').onclick = randomSeed;

/* ---------------------------------------------------------------- refresco de la UI */
let issues = {};
function refresh() {
  for (const b of document.querySelectorAll('[data-tipo]')) b.setAttribute('aria-pressed', String(b.dataset.tipo === tipo));
  for (const p of document.querySelectorAll('[data-params]')) p.hidden = p.dataset.params !== tipo;
  const i = readInputs();
  for (const b of $('interval-presets').children) b.setAttribute('aria-pressed', String(Number(b.dataset.a) === i.a && Number(b.dataset.b) === i.b));
  for (const b of $('replica-presets').children) b.setAttribute('aria-pressed', String(Number(b.dataset.value) === i.replicas));
  issues = check(i);
  setAlert('params-alert', issues.parametros);
  setAlert('interval-alert', issues.intervalo);
  setAlert('runs-alert', issues.replicas);
  const ok = (k) => !issues[k] || issues[k].type === 'warn' && k === 'parametros';
  for (const s of document.querySelectorAll('[data-step]')) s.classList.toggle('valid', s.dataset.step === 'funcion' || ok(s.dataset.step));
  $('formula').innerHTML = formula(i);
  $('pv-interval').textContent = Number.isFinite(i.a) && Number.isFinite(i.b) ? `[${limit(i.a)}, ${limit(i.b)}]` : '—';
  $('pv-width').textContent = Number.isFinite(i.b - i.a) ? fmt(i.b - i.a) : '—';
  $('pv-runs').textContent = Number.isFinite(i.replicas) ? `${integer.format(i.replicas)} · ${$('semilla').value || '—'}` : '—';
  if (!busy) setStatus('');
  drawPreview(blocking() ? null : i);
}
/* bloquea: cualquier error, o avisos de intervalo/réplicas (a > b, N > máximo, N no entero). Un aviso de valores grandes no bloquea. */
const blocking = () => Object.entries(issues).find(([k, x]) => x && (x.type === 'error' || k !== 'parametros'))?.[1];

for (const b of document.querySelectorAll('[data-tipo]')) b.onclick = () => { tipo = b.dataset.tipo; renderExamples(); refresh(); };
for (const b of $('interval-presets').children) b.onclick = () => { $('lim-a').value = b.dataset.a; $('lim-b').value = b.dataset.b; flash('lim-a', 'lim-b'); refresh(); };
for (const b of $('replica-presets').children) b.onclick = () => { $('replicas').value = b.dataset.value; refresh(); };
form.addEventListener('input', refresh);
$('reset').onclick = () => {
  form.reset();
  tipo = 'polinomio';
  $('coefs').innerHTML = '';
  coefInputs();
  renderExamples();
  refresh();
  history.replaceState(null, '', location.pathname);
  toast('Parámetros restablecidos');
};
form.addEventListener('submit', (e) => { e.preventDefault(); run(); });
addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
});

function setStatus(text, type = 'error') {
  if (!text) { $('status').hidden = true; $('status').innerHTML = ''; return; }
  $('status').hidden = false;
  $('status').className = `alert${type === 'error' ? ' error' : ''}`;
  $('status').innerHTML = `<span class="alert-text">${text}</span>`;
}

/* ================================================================ URL compartible */
function toQuery(i) {
  const q = new URLSearchParams({ f: i.funcion, a: i.a, b: i.b, n: i.replicas, s: i.semilla });
  const p = i.parametros;
  if (i.funcion === 'polinomio') q.set('c', p.coeficientes.join(','));
  else for (const [k, v] of Object.entries(p)) q.set(`p_${k}`, v);
  return q.toString();
}
function fromQuery() {
  const q = new URLSearchParams(location.search);
  const f = q.get('f');
  if (!['polinomio', 'exponencial', 'trigonometrica'].includes(f)) return null;
  const n = (k) => Number(q.get(k));
  const parametros = f === 'polinomio'
    ? { coeficientes: (q.get('c') || '0').split(',').slice(0, 11).map(Number) }
    : Object.fromEntries([...q].filter(([k]) => k.startsWith('p_')).map(([k, v]) => [k.slice(2), Number(v)]));
  return { funcion: f, parametros, a: n('a'), b: n('b'), replicas: n('n'), semilla: n('s') };
}

/* ================================================================ simulación */
async function run(override) {
  if (busy) return;
  refresh();
  const inputs = readInputs();
  const bad = blocking();
  if (bad) {
    setStatus(bad.text);
    form.querySelector('[aria-invalid="true"]')?.focus();
    (form.querySelector('.alert:not([hidden])') || $('status')).scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth', block: 'center' });
    return;
  }
  busy = true;
  $('run').disabled = true;
  $('run').querySelector('.arrow').outerHTML = '<span class="spinner arrow" aria-hidden="true"></span>';
  $('run-label').textContent = 'Simulando…';
  setStatus('');
  try {
    const res = await fetch('/api/simular', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inputs) });
    const data = await res.json().catch(() => ({ error: 'Respuesta inválida del servidor.' }));
    if (!res.ok || data.error) throw new Error(data.error || 'No se completó la simulación.');
    result = { ...data, inputs, formulaHTML: formula(inputs) };
    history.replaceState(null, '', `?${toQuery(inputs)}`);
    addHistory();
    showReport(override);
  } catch (e) {
    setStatus(e.message === 'Failed to fetch' ? 'No hay conexión con el servidor. Revisa tu internet e intenta de nuevo.' : e.message);
  } finally {
    busy = false;
    $('run').disabled = false;
    $('run').querySelector('.arrow').outerHTML = '<span class="arrow" aria-hidden="true">→</span>';
    $('run-label').textContent = 'Estimar integral';
  }
}

function slope(rows) {
  const pts = rows.filter((r) => r.error_estandar > 0).map((r) => [Math.log10(r.n), Math.log10(r.error_estandar)]);
  if (pts.length < 2) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
}

const paramNames = { a: 'Base a', b: 'Exponente b', a1: 'Amplitud seno a₁', b1: 'Frecuencia seno b₁', a2: 'Amplitud coseno a₂', b2: 'Frecuencia coseno b₂' };
const SQRT_N = '<span style="white-space:nowrap">1/√N</span>';

function showReport({ scroll = true } = {}) {
  const r = result, margin = r.ic95[1] - r.estimacion;
  $('report-kicker').innerHTML = `${r.funcion} · ${r.formulaHTML}`;
  $('report-title').innerHTML = `∫<span class="lims"><span>${limit(r.a)}</span><span>${limit(r.b)}</span></span>f(x) dx ≈ ${fmt(r.estimacion)}`;
  $('verdict').textContent = `Con ${integer.format(r.replicas)} réplicas el método estima ${fmt(r.estimacion)}; el valor exacto es ${fmt(r.exacta)}. `
    + `Diferencia de ${fmt(r.error_absoluto)}${r.error_relativo === null ? '' : ` (${fmt(r.error_relativo * 100, 2)} %)`}. Tiempo en el servidor: ${fmt(r.segundos, 2)} s.`;
  $('k-est').textContent = fmt(r.estimacion);
  $('k-exact').textContent = fmt(r.exacta);
  $('k-err').textContent = r.error_relativo === null ? fmt(r.error_absoluto) : `${fmt(r.error_relativo * 100, 2)} %`;
  $('k-err-label').textContent = r.error_relativo === null ? 'Error absoluto (exacto = 0)' : 'Error relativo';
  $('k-ic').textContent = `± ${fmt(margin)}`;

  const p = r.inputs.parametros;
  const params = r.inputs.funcion === 'polinomio'
    ? p.coeficientes.map((c, k) => [`a${k}`, num(c)])
    : Object.entries(p).map(([k, v]) => [paramNames[k] ?? k, num(v)]);
  $('used').innerHTML = [['Función', r.funcion], ...params, ['Intervalo [a, b]', `[${limit(r.a)}, ${limit(r.b)}]`],
    ['Réplicas (N)', integer.format(r.replicas)], ['Semilla', String(r.semilla)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');

  $('conv-body').innerHTML = r.convergencia.map((c) =>
    `<tr><th scope="row">${integer.format(c.n)}</th><td>${fmt(c.estimacion)}</td><td>${fmt(c.error_absoluto)}</td><td>${fmt(c.error_estandar)}</td></tr>`).join('');

  conclusion();
  rowsShown = 0;
  $('samples-body').innerHTML = '';
  moreRows(25);
  const n = r.replicas;
  $('samples-note').textContent = `${integer.format(n)} réplicas en [${limit(r.a)}, ${limit(r.b)}]. Ancho b − a = ${fmt(r.b - r.a)}.`;
  $('mean-height').textContent = fmt(r.alturas.reduce((s, v) => s + v, 0) / n);
  $('mean-area').textContent = fmt(r.estimacion);

  const report = $('reporte');
  report.hidden = false;
  $('report-link').hidden = false;
  report.classList.remove('enter');
  void report.offsetWidth;
  report.classList.add('enter');
  showChart();
  if (scroll) {
    $('report-title').focus({ preventScroll: true });
    report.scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth' });
  }
}

function conclusion() {
  const r = result, rows = r.convergencia, first = rows[0], last = rows[rows.length - 1];
  const s = slope(rows), inside = r.exacta >= r.ic95[0] && r.exacta <= r.ic95[1];
  const constant = rows.every((c) => c.error_estandar < 1e-12);
  const converge = constant || (s !== null && s < -0.3 && last.error_estandar < first.error_estandar);
  $('conv-badge').textContent = converge ? 'Sí converge' : 'Sin evidencia clara';
  $('conv-badge').classList.toggle('no', !converge);
  $('conclusion-panel').classList.toggle('no', !converge);
  const parts = [];
  if (constant) {
    parts.push('La función es constante en el intervalo: cada réplica produce exactamente el área, así que la estimación coincide con el valor exacto desde N = 1.');
  } else {
    parts.push(`<strong>${converge ? 'Sí existe convergencia.' : 'La convergencia no es evidente con estos parámetros.'}</strong> Al pasar de N = ${integer.format(first.n)} a N = ${integer.format(last.n)}, el error estándar bajó de ${fmt(first.error_estandar)} a ${fmt(last.error_estandar)} y el error absoluto contra el valor exacto pasó de ${fmt(first.error_absoluto)} a ${fmt(last.error_absoluto)}.`);
    if (s !== null) parts.push(`La pendiente de log(error estándar) contra log(N) es <strong>${fmt(s, 2)}</strong>; la teoría predice −0.50. El error decrece como ${SQRT_N}: multiplicar las réplicas por 100 reduce el error unas 10 veces.`);
    parts.push(`Con ${integer.format(r.replicas)} réplicas, el valor exacto ${fmt(r.exacta)} ${inside ? '<strong>sí cae</strong>' : '<strong>no cae</strong>'} dentro del IC 95% [${fmt(r.ic95[0])}, ${fmt(r.ic95[1])}]${inside ? '.' : '. Esto pasa en cerca del 5% de las corridas por azar; prueba con más réplicas u otra semilla.'}`);
    parts.push('La convergencia está garantizada por la ley de los grandes números porque f es continua y acotada en [a, b]; la velocidad ${SQRT_N} no depende de qué tan complicada sea la función.');
  }
  $('conclusion').innerHTML = parts.map((t) => `<p>${t}</p>`).join('');
}

function moreRows(count) {
  const r = result, end = Math.min(r.replicas, rowsShown + count);
  let html = '';
  for (let k = rowsShown; k < end; k++) html += `<tr><th scope="row">${k + 1}</th><td>${fmt(r.x[k], 6)}</td><td>${fmt(r.alturas[k], 6)}</td><td>${fmt(r.areas[k], 6)}</td></tr>`;
  $('samples-body').insertAdjacentHTML('beforeend', html);
  rowsShown = end;
  $('more').hidden = rowsShown >= r.replicas;
  $('more').textContent = `Mostrar más filas (${integer.format(rowsShown)} de ${integer.format(r.replicas)})`;
}
$('more').onclick = () => moreRows(200);

$('download').onclick = () => {
  const r = result;
  const lines = ['replica,x,altura_f(x),area_(b-a)f(x)'];
  for (let k = 0; k < r.replicas; k++) lines.push(`${k + 1},${r.x[k]},${r.alturas[k]},${r.areas[k]}`);
  lines.push('', `funcion,"${plain(r.formulaHTML)}"`, `a,${r.a}`, `b,${r.b}`, `semilla,${r.semilla}`, `estimacion,${r.estimacion}`, `exacta,${r.exacta}`, `error_estandar,${r.error_estandar}`, `ic95_inf,${r.ic95[0]}`, `ic95_sup,${r.ic95[1]}`);
  const url = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: `montecarlo_${r.inputs.funcion}_${r.replicas}.csv` }).click();
  URL.revokeObjectURL(url);
  toast('CSV descargado');
};

$('reseed').onclick = () => { randomSeed(); run({ scroll: false }); };
$('share').onclick = () => copy(location.href, 'Enlace copiado: abre exactamente esta corrida');
$('copy').onclick = () => {
  const r = result;
  const text = [
    `Integración Monte Carlo — ${r.funcion}`,
    plain(r.formulaHTML),
    `Intervalo: [${limit(r.a)}, ${limit(r.b)}]   Réplicas: ${integer.format(r.replicas)}   Semilla: ${r.semilla}`,
    `Estimación: ${fmt(r.estimacion, 6)}`,
    `Valor exacto: ${fmt(r.exacta, 6)}`,
    `Error absoluto: ${fmt(r.error_absoluto, 6)}${r.error_relativo === null ? '' : `   Error relativo: ${fmt(r.error_relativo * 100, 3)} %`}`,
    `IC 95%: [${fmt(r.ic95[0], 6)}, ${fmt(r.ic95[1], 6)}]`,
    '',
    'Estudio de convergencia (N | estimación | error abs. | error est.):',
    ...r.convergencia.map((c) => `${integer.format(c.n)} | ${fmt(c.estimacion)} | ${fmt(c.error_absoluto)} | ${fmt(c.error_estandar)}`),
    '',
    'Conclusión:',
    $('conclusion').innerText,
  ].join('\n');
  copy(text, 'Resumen copiado: pégalo en tu documento');
};

/* ================================================================ historial */
let runs = store.get('historial', []);
function addHistory() {
  const r = result;
  runs.unshift({ id: Date.now(), inputs: r.inputs, formula: plain(r.formulaHTML), est: r.estimacion, exact: r.exacta, err: r.error_relativo ?? r.error_absoluto, rel: r.error_relativo !== null });
  runs = runs.slice(0, 20);
  store.set('historial', runs);
  renderHistory();
}
function renderHistory() {
  const body = $('history-body');
  if (!runs.length) { body.innerHTML = '<tr><td colspan="8" class="history-empty">Aún no hay corridas guardadas.</td></tr>'; return; }
  body.innerHTML = runs.map((h, k) => `<tr data-run="${k}" tabindex="0" style="cursor:pointer" class="${k === 0 ? 'current' : ''}" title="Volver a cargar esta corrida">
    <th scope="row">${runs.length - k}</th><td style="font-family:var(--sans);text-align:left">${h.formula}</td><td>[${limit(h.inputs.a)}, ${limit(h.inputs.b)}]</td>
    <td>${integer.format(h.inputs.replicas)}</td><td>${h.inputs.semilla}</td><td>${fmt(h.est)}</td><td>${fmt(h.exact)}</td><td>${h.rel ? `${fmt(h.err * 100, 2)} %` : fmt(h.err)}</td></tr>`).join('');
  for (const tr of body.querySelectorAll('[data-run]')) {
    const load = () => { const h = runs[tr.dataset.run]; writeInputs(h.inputs); renderExamples(); runs.splice(tr.dataset.run, 1); run(); };
    tr.onclick = load;
    tr.onkeydown = (e) => { if (e.key === 'Enter') load(); };
  }
}
$('clear-history').onclick = () => { runs = []; store.set('historial', runs); renderHistory(); toast('Historial borrado'); };

/* ================================================================ gráficas */
function setup(canvas) {
  const dpr = devicePixelRatio || 1, { width, height } = canvas.getBoundingClientRect();
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, w: width, h: height };
}

function niceTicks(min, max, count = 5) {
  const span = max - min || 1, step0 = span / count, mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || 10 * mag;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}
const tickLabel = (v) => {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return v.toExponential(0).replace('+', '');
  return v.toLocaleString('es-MX', { maximumFractionDigits: 3 });
};

/* crea escalas y dibuja ejes; log en x y/o y opcional */
function axes(ctx, w, h, { x: [x0, x1], y: [y0, y1], logX = false, logY = false, pad = { l: 58, r: 16, t: 14, b: 32 }, xLabel = '', yLabel = '' }) {
  const L = (v) => Math.log10(v);
  const tx = logX ? L : (v) => v, ty = logY ? L : (v) => v;
  const [a0, a1, b0, b1] = [tx(x0), tx(x1), ty(y0), ty(y1)];
  const sx = (v) => pad.l + ((tx(v) - a0) / (a1 - a0 || 1)) * (w - pad.l - pad.r);
  const sy = (v) => h - pad.b - ((ty(v) - b0) / (b1 - b0 || 1)) * (h - pad.t - pad.b);
  ctx.font = '11px "JetBrains Mono", monospace';
  ctx.lineWidth = 1;
  const xt = logX ? decades(x0, x1) : niceTicks(x0, x1, Math.max(3, Math.floor(w / 90)));
  const yt = logY ? decades(y0, y1) : niceTicks(y0, y1, Math.max(3, Math.floor(h / 55)));
  ctx.fillStyle = C.muted;
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const v of yt) {
    const y = sy(v);
    ctx.strokeStyle = v === 0 && !logY ? C.axis : C.grid;
    line(ctx, pad.l, y, w - pad.r, y);
    ctx.fillText(logY ? pow(v) : tickLabel(v), pad.l - 8, y);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const v of xt) ctx.fillText(logX ? pow(v) : tickLabel(v), sx(v), h - pad.b + 8);
  ctx.strokeStyle = C.axis;
  line(ctx, pad.l, h - pad.b, w - pad.r, h - pad.b);
  if (xLabel) { ctx.textAlign = 'right'; ctx.fillText(xLabel, w - pad.r, h - pad.b - 16); }
  if (yLabel) { ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.fillText(yLabel, pad.l + 6, pad.t); }
  return { sx, sy, pad };
}
const decades = (a, b) => { const out = []; for (let e = Math.floor(Math.log10(a)); e <= Math.ceil(Math.log10(b)); e++) if (10 ** e >= a * 0.999 && 10 ** e <= b * 1.001) out.push(10 ** e); return out; };
const pow = (v) => { const e = Math.round(Math.log10(v)); return e >= 0 && e <= 5 ? integer.format(v) : `1e${e}`; };
function line(ctx, x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
function path(ctx, pts, sx, sy) { ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(sx(x), sy(y)) : ctx.moveTo(sx(x), sy(y)))); }
function range(values, includeZero = false) {
  let lo = Math.min(...values), hi = Math.max(...values);
  if (includeZero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (lo === hi) { lo -= 1; hi += 1; }
  const m = (hi - lo) * 0.08;
  return [lo - (includeZero && lo === 0 ? 0 : m), hi + (includeZero && hi === 0 ? 0 : m)];
}
function message(ctx, w, h, text) {
  ctx.fillStyle = C.muted; ctx.font = '13px Manrope, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
}

function drawPreview(i) {
  const { ctx, w, h } = setup($('preview'));
  if (!i) return message(ctx, w, h, 'Corrige los parámetros para ver la curva');
  const f = evaluator(i), curve = [];
  for (let k = 0; k < 200; k++) { const x = i.a + ((i.b - i.a) * k) / 199; curve.push([x, f(x)]); }
  if (curve.some(([, y]) => !Number.isFinite(y))) return message(ctx, w, h, 'La función crece demasiado en este intervalo');
  const { sx, sy } = axes(ctx, w, h, { x: [i.a, i.b], y: range(curve.map((p) => p[1]), true), pad: { l: 48, r: 12, t: 12, b: 28 } });
  path(ctx, [[curve[0][0], 0], ...curve, [curve[curve.length - 1][0], 0]], sx, sy);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, alpha(C.accent, 0.28)); grad.addColorStop(1, alpha(C.accent, 0.06));
  ctx.fillStyle = grad; ctx.fill();
  path(ctx, curve, sx, sy); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  $('preview').setAttribute('aria-label', `Gráfica de ${$('formula').textContent} en [${limit(i.a)}, ${limit(i.b)}]`);
}

const charts = {
  muestras: {
    title: 'Puntos aleatorios y sus alturas',
    note: (r) => `Cada línea es una réplica: un xᵢ uniforme y su altura f(xᵢ). El rectángulo sombreado tiene altura promedio ȳ = ${fmt(r.estimacion / (r.b - r.a))} y área ${fmt(r.estimacion)}.${r.replicas > 400 ? ` Se dibujan las primeras 400 de ${integer.format(r.replicas)}.` : ''}`,
    legend: () => [['box', alpha(C.exact, 0.16), 'Área estimada (b − a)·ȳ'], ['', C.accent, 'Alturas f(xᵢ)'], ['', C.ink, 'f(x)']],
    draw(ctx, w, h, r, t = 1, hover) {
      const n = Math.min(400, r.replicas), shown = Math.ceil(n * t), mean = r.estimacion / (r.b - r.a);
      const { sx, sy } = axes(ctx, w, h, { x: [r.a, r.b], y: range([...r.curva.map((p) => p[1]), mean], true), xLabel: 'x', yLabel: 'f(x)' });
      ctx.fillStyle = alpha(C.exact, 0.12);
      ctx.fillRect(sx(r.a), Math.min(sy(0), sy(mean)), sx(r.b) - sx(r.a), Math.abs(sy(mean) - sy(0)));
      ctx.setLineDash([5, 4]); ctx.strokeStyle = C.exact; ctx.lineWidth = 1.5; line(ctx, sx(r.a), sy(mean), sx(r.b), sy(mean)); ctx.setLineDash([]); ctx.lineWidth = 1;
      ctx.strokeStyle = alpha(C.accent, 0.4);
      for (let k = 0; k < shown; k++) line(ctx, sx(r.x[k]), sy(0), sx(r.x[k]), sy(r.alturas[k]));
      ctx.fillStyle = C.accent;
      for (let k = 0; k < shown; k++) { ctx.beginPath(); ctx.arc(sx(r.x[k]), sy(r.alturas[k]), 2, 0, 7); ctx.fill(); }
      path(ctx, r.curva, sx, sy); ctx.strokeStyle = C.ink; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = C.exact; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(`ȳ = ${fmt(mean, 3)}`, sx(r.a) + 6, sy(mean) - 4);
      if (hover) {
        let best = -1, d = 24;
        for (let k = 0; k < n; k++) { const dd = Math.abs(sx(r.x[k]) - hover.x); if (dd < d) { d = dd; best = k; } }
        if (best >= 0) {
          ctx.strokeStyle = C.ink; ctx.lineWidth = 2; line(ctx, sx(r.x[best]), sy(0), sx(r.x[best]), sy(r.alturas[best])); ctx.lineWidth = 1;
          return { x: sx(r.x[best]), y: sy(r.alturas[best]), html: `réplica ${best + 1}<br>x = ${fmt(r.x[best])}<br>f(x) = ${fmt(r.alturas[best])}<br>área = ${fmt(r.areas[best])}` };
        }
      }
    },
  },
  convergencia: {
    title: 'Convergencia de la estimación',
    note: (r) => `Estimación acumulada después de n réplicas (eje logarítmico). La banda es el IC 95%; se estrecha como 1/√n alrededor del valor exacto ${fmt(r.exacta)}.`,
    legend: () => [['', C.accent, 'Estimación con n réplicas'], ['box', alpha(C.accent, 0.18), 'IC 95%'], ['dash', C.exact, 'Valor exacto']],
    draw(ctx, w, h, r, t = 1, hover) {
      const tr = r.trayectoria, cut = Math.max(2, Math.ceil(tr.length * t)), pts = tr.slice(0, cut);
      const tail = tr.filter(([n]) => n >= Math.min(10, r.replicas));
      const yr = range([...tail.flatMap(([, m, e]) => [m - e, m + e]), r.exacta]);
      const { sx, sy } = axes(ctx, w, h, { x: [1, Math.max(10, r.replicas)], y: yr, logX: true, xLabel: 'n (réplicas)', yLabel: 'Î' });
      ctx.save(); ctx.beginPath(); ctx.rect(58, 0, w, h - 32); ctx.clip();
      ctx.beginPath();
      pts.forEach(([n, m, e], k) => (k ? ctx.lineTo(sx(n), sy(m + e)) : ctx.moveTo(sx(n), sy(m + e))));
      [...pts].reverse().forEach(([n, m, e]) => ctx.lineTo(sx(n), sy(m - e)));
      ctx.fillStyle = alpha(C.accent, 0.16); ctx.fill();
      ctx.setLineDash([6, 4]); ctx.strokeStyle = C.exact; ctx.lineWidth = 1.5; line(ctx, sx(1), sy(r.exacta), sx(Math.max(10, r.replicas)), sy(r.exacta)); ctx.setLineDash([]);
      path(ctx, pts.map(([n, m]) => [n, m]), sx, sy); ctx.strokeStyle = C.accent; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      ctx.restore();
      if (hover) {
        let best = pts[0];
        for (const p of pts) if (Math.abs(sx(p[0]) - hover.x) < Math.abs(sx(best[0]) - hover.x)) best = p;
        ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(sx(best[0]), sy(best[1]), 4, 0, 7); ctx.fill();
        return { x: sx(best[0]), y: sy(best[1]), html: `n = ${integer.format(best[0])}<br>Î = ${fmt(best[1])}<br>± ${fmt(best[2])}` };
      }
    },
  },
  error: {
    title: 'Error contra tamaño de muestra',
    note: () => 'Ejes logarítmicos. Una recta con pendiente −1/2 indica que el error cae como 1/√N, la velocidad teórica de Monte Carlo.',
    legend: () => [['', C.accent, 'Error absoluto |Î − I|'], ['', C.ink, 'Error estándar s/√N'], ['dash', C.exact, 'Referencia ∝ 1/√N']],
    draw(ctx, w, h, r, t = 1, hover) {
      const rows = r.convergencia, vals = rows.flatMap((c) => [c.error_absoluto, c.error_estandar]).filter((v) => v > 0);
      if (!vals.length) return message(ctx, w, h, 'Error cero: la función es constante.');
      const lo = 10 ** Math.floor(Math.log10(Math.min(...vals))), hi = 10 ** Math.ceil(Math.log10(Math.max(...vals)));
      const { sx, sy } = axes(ctx, w, h, { x: [rows[0].n, rows[rows.length - 1].n], y: [lo, hi], logX: true, logY: true, pad: { l: 58, r: 22, t: 14, b: 32 }, xLabel: 'N', yLabel: 'error' });
      const ref = rows[0].error_estandar;
      if (ref > 0) { ctx.setLineDash([5, 4]); ctx.strokeStyle = C.exact; ctx.lineWidth = 1.5; line(ctx, sx(rows[0].n), sy(ref), sx(rows[rows.length - 1].n), sy(ref * Math.sqrt(rows[0].n / rows[rows.length - 1].n))); ctx.setLineDash([]); }
      const k = Math.max(1, Math.ceil(rows.length * t));
      for (const [key, color] of [['error_estandar', C.ink], ['error_absoluto', C.accent]]) {
        const pts = rows.slice(0, k).filter((c) => c[key] > 0);
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.75;
        path(ctx, pts.map((c) => [c.n, c[key]]), sx, sy); ctx.stroke();
        for (const c of pts) { ctx.beginPath(); ctx.arc(sx(c.n), sy(c[key]), 4, 0, 7); ctx.fill(); }
      }
      ctx.lineWidth = 1;
      if (hover) {
        let best = rows[0];
        for (const c of rows) if (Math.abs(sx(c.n) - hover.x) < Math.abs(sx(best.n) - hover.x)) best = c;
        return { x: sx(best.n), y: sy(Math.max(best.error_estandar, lo)), html: `N = ${integer.format(best.n)}<br>Î = ${fmt(best.estimacion)}<br>error abs. = ${fmt(best.error_absoluto)}<br>error est. = ${fmt(best.error_estandar)}` };
      }
    },
  },
  distribucion: {
    title: 'Distribución de las áreas individuales',
    note: (r) => `Histograma de (b − a)·f(xᵢ). Su promedio, ${fmt(r.estimacion)}, es la estimación de la integral.`,
    legend: () => [['box', alpha(C.accent, 0.55), 'Réplicas por intervalo'], ['', C.accent, 'Promedio (estimación)'], ['dash', C.exact, 'Valor exacto']],
    draw(ctx, w, h, r, t = 1, hover) {
      const A = r.areas, bins = Math.min(40, Math.max(8, Math.round(Math.sqrt(A.length))));
      let lo = Math.min(...A), hi = Math.max(...A);
      if (lo === hi) { lo -= 1; hi += 1; }
      const width = (hi - lo) / bins, counts = new Array(bins).fill(0);
      for (const v of A) counts[Math.min(bins - 1, Math.floor((v - lo) / width))]++;
      const xr = [Math.min(lo, r.exacta), Math.max(hi, r.exacta)];
      const { sx, sy } = axes(ctx, w, h, { x: xr, y: [0, Math.max(...counts) * 1.1], xLabel: 'área', yLabel: 'frecuencia' });
      counts.forEach((c, k) => {
        const x0 = sx(lo + k * width), x1 = sx(lo + (k + 1) * width), hh = sy(0) - sy(c * t);
        ctx.fillStyle = hover && hover.x >= x0 && hover.x < x1 ? C.accent : alpha(C.accent, 0.5);
        ctx.fillRect(x0 + 0.5, sy(0) - hh, Math.max(1, x1 - x0 - 1), hh);
      });
      ctx.strokeStyle = C.accent; ctx.lineWidth = 2.5; line(ctx, sx(r.estimacion), sy(0), sx(r.estimacion), 14); ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]); ctx.strokeStyle = C.exact; line(ctx, sx(r.exacta), sy(0), sx(r.exacta), 14); ctx.setLineDash([]); ctx.lineWidth = 1;
      if (hover) {
        const k = Math.floor((hover.x - sx(lo)) / (sx(lo + width) - sx(lo)));
        if (k >= 0 && k < bins) return { x: sx(lo + (k + 0.5) * width), y: sy(counts[k]), html: `[${fmt(lo + k * width, 3)}, ${fmt(lo + (k + 1) * width, 3)})<br>${integer.format(counts[k])} réplicas` };
      }
    },
  },
};

const chartButtons = document.querySelectorAll('[data-chart]');
for (const b of chartButtons) b.onclick = () => { chart = b.dataset.chart; showChart(); };

function showChart(animate = true) {
  if (!result) return;
  for (const b of chartButtons) b.setAttribute('aria-pressed', String(b.dataset.chart === chart));
  const c = charts[chart];
  $('chart-title').textContent = c.title;
  $('chart-note').textContent = c.note(result);
  $('chart').setAttribute('aria-label', `${c.title}. ${c.note(result)}`);
  $('legend').innerHTML = c.legend().map(([cls, color, label]) =>
    `<span><i class="${cls}" style="${cls === 'box' ? 'background' : 'border-color'}:${color}"></i>${label}</span>`).join('');
  $('tip').hidden = true;
  cancelAnimationFrame(frame);
  if (!animate || motion.matches) return render(1);
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, (now - start) / 700);
    render(1 - (1 - t) ** 3);
    if (t < 1) frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}

function render(t = 1, hover) {
  const { ctx, w, h } = setup($('chart'));
  const tip = charts[chart].draw(ctx, w, h, result, t, hover);
  const el = $('tip');
  if (tip) {
    el.innerHTML = tip.html;
    el.hidden = false;
    el.style.left = `${Math.min(Math.max(tip.x, 80), w - 80)}px`;
    el.style.top = `${Math.max(tip.y, 80)}px`;
  } else el.hidden = true;
}

$('chart').addEventListener('pointermove', (e) => {
  if (!result) return;
  cancelAnimationFrame(frame);
  const box = e.currentTarget.getBoundingClientRect();
  render(1, { x: e.clientX - box.left, y: e.clientY - box.top });
});
$('chart').addEventListener('pointerleave', () => result && render(1));

function redrawAll() {
  readColors();
  refresh();
  if (result) showChart(false);
}
let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(redrawAll, 120); });

/* ================================================================ inicio */
syncThemeButton();
readColors();
heroArt();
coefInputs();
renderExamples();
renderHistory();
const shared = fromQuery();
if (shared) {
  writeInputs(shared);
  renderExamples();
  run();
} else refresh();
document.fonts?.ready.then(redrawAll);
