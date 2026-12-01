const $ = (id) => document.getElementById(id);
const form = $('form');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const integer = new Intl.NumberFormat('es-MX');
const coral = '#be432d', ink = '#1b1916', muted = '#625c54', rule = '#dfd9cf';
let tipo = 'polinomio', result = null, chart = 'muestras', rowsShown = 0, frame;

/* ----------------------------------------------------------- formato */
function fmt(v, d = 4) {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e7 || a < 1e-4)) return v.toExponential(3).replace('e', '×10^').replace('+', '');
  return v.toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });
}
const num = (v) => v.toLocaleString('es-MX', { maximumFractionDigits: 6 });
function limit(v) {
  const k = v / Math.PI;
  if (v !== 0 && Math.abs(k - Math.round(k)) < 1e-9 && Math.abs(k) <= 8) {
    const r = Math.round(k);
    return (r < 0 ? '−' : '') + (Math.abs(r) === 1 ? '' : Math.abs(r)) + 'π';
  }
  return num(v).replace('-', '−');
}
const coefTerm = (c, sub) => `<span>${num(c)}</span>${sub}`;

/* ----------------------------------------------------------- entradas */
function coefInputs() {
  const n = Math.max(0, Math.min(10, Math.round(Number($('grado').value) || 0)));
  const box = $('coefs');
  const old = [...box.querySelectorAll('input')].map((i) => i.value);
  const defaults = ['1', '2', '3'];
  box.innerHTML = '';
  for (let i = 0; i <= n; i++) {
    const label = document.createElement('label');
    label.innerHTML = `<span>a<sub>${i}</sub>${i ? ` · x${i > 1 ? `<sup>${i}</sup>` : ''}` : ''}</span><input type="number" step="any" data-coef="${i}" aria-label="Coeficiente a${i}">`;
    label.querySelector('input').value = old[i] ?? defaults[i] ?? '0';
    box.append(label);
  }
}

function readInputs() {
  const v = (id) => Number($(id).value);
  const parametros = {
    polinomio: () => ({ coeficientes: [...$('coefs').querySelectorAll('input')].map((i) => Number(i.value)) }),
    exponencial: () => ({ a: v('exp-a'), b: v('exp-b') }),
    trigonometrica: () => ({ a1: v('trig-a1'), b1: v('trig-b1'), a2: v('trig-a2'), b2: v('trig-b2') }),
  }[tipo]();
  return { funcion: tipo, parametros, a: v('lim-a'), b: v('lim-b'), replicas: v('replicas'), semilla: v('semilla') };
}

function validate(i) {
  const values = [i.a, i.b, i.replicas, i.semilla, ...Object.values(i.parametros).flat()];
  const visible = [...form.querySelectorAll(`[data-params="${i.funcion}"] input, #lim-a, #lim-b, #replicas, #semilla`)];
  if (visible.some((el) => el.value.trim() === '') || values.some((x) => !Number.isFinite(x))) return 'Completa todos los parámetros con números.';
  if (i.funcion === 'polinomio' && !(Number($('grado').value) >= 0 && Number($('grado').value) <= 10)) return 'El grado debe estar entre 0 y 10.';
  if (i.funcion === 'exponencial' && i.parametros.a <= 0) return 'La base a debe ser mayor que 0.';
  if (!(i.a < i.b)) return 'El intervalo debe cumplir a < b.';
  if (!Number.isInteger(i.replicas) || i.replicas < 1 || i.replicas > 50000) return 'Las réplicas deben ser un entero entre 1 y 50,000.';
  if (!Number.isInteger(i.semilla) || i.semilla < 0) return 'La semilla debe ser un entero positivo.';
  return '';
}

/* misma función que en Python, sólo para la vista previa */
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
  if (i.funcion === 'exponencial') return `f(x) = ${num(p.a)}<sup>${num(p.b) === '1' ? '' : num(p.b)}x</sup>`;
  const t = (a, b, fn) => `${num(a)}·${fn}(${num(b) === '1' ? '' : num(b)}x)`;
  return `f(x) = ${t(p.a1, p.b1, 'sen')} ${p.a2 < 0 ? '−' : '+'} ${t(Math.abs(p.a2), p.b2, 'cos')}`;
}

const hints = {
  polinomio: 'f(x) = a₀ + a₁x + a₂x² + ⋯ + aₙxⁿ',
  exponencial: 'f(x) = a^(b·x), con base a > 0',
  trigonometrica: 'f(x) = a₁·sen(b₁x) + a₂·cos(b₂x)',
};

function refresh() {
  for (const b of document.querySelectorAll('[data-tipo]')) b.setAttribute('aria-pressed', String(b.dataset.tipo === tipo));
  for (const p of document.querySelectorAll('[data-params]')) p.hidden = p.dataset.params !== tipo;
  $('tipo-hint').textContent = hints[tipo];
  const i = readInputs();
  for (const b of $('interval-presets').children) b.setAttribute('aria-pressed', String(Number(b.dataset.a) === i.a && Number(b.dataset.b) === i.b));
  for (const b of $('replica-presets').children) b.setAttribute('aria-pressed', String(Number(b.dataset.value) === i.replicas));
  $('formula').innerHTML = formula(i);
  $('pv-interval').textContent = `[${limit(i.a)}, ${limit(i.b)}]`;
  $('pv-width').textContent = Number.isFinite(i.b - i.a) ? fmt(i.b - i.a) : '—';
  $('pv-runs').textContent = Number.isFinite(i.replicas) ? integer.format(i.replicas) : '—';
  const error = validate(i);
  if (!$('run').disabled) $('status').textContent = error;
  drawPreview(error ? null : i);
}

for (const b of document.querySelectorAll('[data-tipo]')) b.onclick = () => { tipo = b.dataset.tipo; refresh(); };
for (const b of $('interval-presets').children) b.onclick = () => { $('lim-a').value = b.dataset.a; $('lim-b').value = b.dataset.b; refresh(); };
for (const b of $('replica-presets').children) b.onclick = () => { $('replicas').value = b.dataset.value; refresh(); };
$('grado').addEventListener('input', () => { coefInputs(); refresh(); });
form.addEventListener('input', refresh);
$('reset').onclick = () => {
  form.reset();
  tipo = 'polinomio';
  $('coefs').innerHTML = '';
  coefInputs();
  refresh();
};
form.addEventListener('submit', (e) => { e.preventDefault(); run(); });

/* ----------------------------------------------------------- simulación */
async function run() {
  const inputs = readInputs();
  const error = validate(inputs);
  if (error) { $('status').textContent = error; return; }
  $('run').disabled = true;
  $('status').textContent = 'Simulando en el servidor…';
  try {
    const res = await fetch('/api/simular', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inputs) });
    const data = await res.json().catch(() => ({ error: 'Respuesta inválida del servidor.' }));
    if (!res.ok || data.error) throw new Error(data.error || 'No se completó la simulación.');
    result = { ...data, inputs, formulaHTML: formula(inputs) };
    $('status').textContent = '';
    showReport();
  } catch (e) {
    $('status').textContent = e.message === 'Failed to fetch' ? 'No hay conexión con el servidor.' : e.message;
  } finally {
    $('run').disabled = false;
  }
}

function slope(rows) {
  const pts = rows.filter((r) => r.error_estandar > 0).map((r) => [Math.log10(r.n), Math.log10(r.error_estandar)]);
  if (pts.length < 2) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
}

function showReport() {
  const r = result, margin = r.ic95[1] - r.estimacion;
  $('report-kicker').innerHTML = `${r.funcion} · ${r.formulaHTML}`;
  $('report-title').innerHTML = `∫<span class="lims"><span>${limit(r.a)}</span><span>${limit(r.b)}</span></span>f(x) dx ≈ ${fmt(r.estimacion)}`;
  $('verdict').textContent = `Con ${integer.format(r.replicas)} réplicas el método estima ${fmt(r.estimacion)}; el valor exacto es ${fmt(r.exacta)}. `
    + `Diferencia de ${fmt(r.error_absoluto)}${r.error_relativo === null ? '' : ` (${fmt(r.error_relativo * 100, 2)} %)`}. Tiempo en el servidor: ${fmt(r.segundos, 2)} s.`;
  $('k-est').textContent = fmt(r.estimacion);
  $('k-exact').textContent = fmt(r.exacta);
  $('k-err').textContent = r.error_relativo === null ? fmt(r.error_absoluto) : `${fmt(r.error_relativo * 100, 2)} %`;
  $('k-err').previousElementSibling.textContent = r.error_relativo === null ? 'Error absoluto (exacto = 0)' : 'Error relativo';
  $('k-ic').textContent = `± ${fmt(margin)}`;

  const p = r.inputs.parametros;
  const params = r.inputs.funcion === 'polinomio'
    ? p.coeficientes.map((c, k) => [`a${k}`, num(c)])
    : Object.entries(p).map(([k, v]) => [k, num(v)]);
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
  $('report-title').focus({ preventScroll: true });
  report.scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth' });
}

function conclusion() {
  const r = result, rows = r.convergencia, first = rows[0], last = rows[rows.length - 1];
  const s = slope(rows), inside = r.exacta >= r.ic95[0] && r.exacta <= r.ic95[1];
  const constant = rows.every((c) => c.error_estandar < 1e-12);
  const converge = constant || (s !== null && s < -0.3 && last.error_estandar < first.error_estandar);
  $('conv-badge').textContent = converge ? 'Sí converge' : 'Sin evidencia clara';
  $('conv-badge').classList.toggle('no', !converge);
  const parts = [];
  if (constant) {
    parts.push('La función es constante en el intervalo: cada réplica produce exactamente el área, así que la estimación coincide con el valor exacto desde N = 1.');
  } else {
    parts.push(`<strong>${converge ? 'Sí existe convergencia.' : 'La convergencia no es evidente con estos parámetros.'}</strong> Al pasar de N = ${integer.format(first.n)} a N = ${integer.format(last.n)}, el error estándar bajó de ${fmt(first.error_estandar)} a ${fmt(last.error_estandar)} y el error absoluto contra el valor exacto pasó de ${fmt(first.error_absoluto)} a ${fmt(last.error_absoluto)}.`);
    if (s !== null) parts.push(`La pendiente de log(error estándar) contra log(N) es <strong>${fmt(s, 2)}</strong>; la teoría predice −0.50. El error decrece como 1/√N: multiplicar las réplicas por 100 reduce el error unas 10 veces.`);
    parts.push(`Con tus ${integer.format(r.replicas)} réplicas, el valor exacto ${fmt(r.exacta)} ${inside ? '<strong>sí cae</strong>' : '<strong>no cae</strong>'} dentro del IC 95% [${fmt(r.ic95[0])}, ${fmt(r.ic95[1])}]${inside ? '.' : '. Esto pasa en cerca del 5% de las corridas por azar; prueba con más réplicas u otra semilla.'}`);
    parts.push('La convergencia está garantizada por la ley de los grandes números porque f es continua y acotada en [a, b]; la velocidad 1/√N no depende de qué tan complicada sea la función.');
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
  lines.push('', `estimacion,${r.estimacion}`, `exacta,${r.exacta}`, `error_estandar,${r.error_estandar}`, `ic95_inf,${r.ic95[0]}`, `ic95_sup,${r.ic95[1]}`);
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  Object.assign(document.createElement('a'), { href: url, download: `montecarlo_${r.inputs.funcion}_${r.replicas}.csv` }).click();
  URL.revokeObjectURL(url);
};

/* ----------------------------------------------------------- gráficas */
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
  ctx.font = '11px "IBM Plex Mono", monospace';
  ctx.lineWidth = 1;
  const xt = logX ? decades(x0, x1) : niceTicks(x0, x1, Math.max(3, Math.floor(w / 90)));
  const yt = logY ? decades(y0, y1) : niceTicks(y0, y1, Math.max(3, Math.floor(h / 55)));
  ctx.fillStyle = muted;
  ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  for (const v of yt) {
    const y = sy(v);
    ctx.strokeStyle = v === 0 && !logY ? '#b9b0a4' : '#ebe5dc';
    line(ctx, pad.l, y, w - pad.r, y);
    ctx.fillText(logY ? pow(v) : tickLabel(v), pad.l - 8, y);
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  for (const v of xt) ctx.fillText(logX ? pow(v) : tickLabel(v), sx(v), h - pad.b + 8);
  ctx.strokeStyle = '#b9b0a4';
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

/* área bajo la curva con relleno positivo/negativo */
function curveArea(ctx, curve, sx, sy, alpha = 0.14) {
  ctx.save();
  path(ctx, [[curve[0][0], 0], ...curve, [curve[curve.length - 1][0], 0]], sx, sy);
  ctx.closePath();
  ctx.fillStyle = `rgba(190, 67, 45, ${alpha})`;
  ctx.fill();
  ctx.restore();
  path(ctx, curve, sx, sy);
  ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
}

function drawPreview(i) {
  const { ctx, w, h } = setup($('preview'));
  if (!i) { ctx.fillStyle = muted; ctx.font = '13px Geist, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Completa los parámetros', w / 2, h / 2); return; }
  const f = evaluator(i), curve = [];
  for (let k = 0; k < 200; k++) { const x = i.a + ((i.b - i.a) * k) / 199; curve.push([x, f(x)]); }
  if (curve.some(([, y]) => !Number.isFinite(y))) { ctx.fillStyle = muted; ctx.font = '13px Geist, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('La función crece demasiado en este intervalo', w / 2, h / 2); return; }
  const { sx, sy } = axes(ctx, w, h, { x: [i.a, i.b], y: range(curve.map((p) => p[1]), true), pad: { l: 48, r: 12, t: 12, b: 28 } });
  curveArea(ctx, curve, sx, sy, 0.18);
  $('preview').setAttribute('aria-label', `Gráfica de ${$('formula').textContent} en [${limit(i.a)}, ${limit(i.b)}]`);
}

const charts = {
  muestras: {
    title: 'Puntos aleatorios y sus alturas',
    note: (r) => `Cada línea es una réplica: un xᵢ uniforme y su altura f(xᵢ). El rectángulo gris tiene altura promedio ȳ = ${fmt(r.estimacion / (r.b - r.a))} y área ${fmt(r.estimacion)}.${r.replicas > 400 ? ` Se dibujan las primeras 400 de ${integer.format(r.replicas)}.` : ''}`,
    legend: [['box', 'rgba(27,25,22,.10)', 'Área estimada (b − a)·ȳ'], ['', coral, 'Alturas f(xᵢ)'], ['', ink, 'f(x)']],
    draw(ctx, w, h, r, t = 1, hover) {
      const n = Math.min(400, r.replicas), shown = Math.ceil(n * t), mean = r.estimacion / (r.b - r.a);
      const { sx, sy } = axes(ctx, w, h, { x: [r.a, r.b], y: range([...r.curva.map((p) => p[1]), mean], true), xLabel: 'x', yLabel: 'f(x)' });
      ctx.fillStyle = 'rgba(27,25,22,.08)';
      ctx.fillRect(sx(r.a), Math.min(sy(0), sy(mean)), sx(r.b) - sx(r.a), Math.abs(sy(mean) - sy(0)));
      ctx.setLineDash([5, 4]); ctx.strokeStyle = muted; line(ctx, sx(r.a), sy(mean), sx(r.b), sy(mean)); ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(190,67,45,.38)';
      for (let k = 0; k < shown; k++) line(ctx, sx(r.x[k]), sy(0), sx(r.x[k]), sy(r.alturas[k]));
      ctx.fillStyle = coral;
      for (let k = 0; k < shown; k++) { ctx.beginPath(); ctx.arc(sx(r.x[k]), sy(r.alturas[k]), 2, 0, 7); ctx.fill(); }
      path(ctx, r.curva, sx, sy); ctx.strokeStyle = ink; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = muted; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      ctx.fillText(`ȳ = ${fmt(mean, 3)}`, sx(r.a) + 6, sy(mean) - 4);
      if (hover) {
        let best = -1, d = 24;
        for (let k = 0; k < n; k++) { const dd = Math.abs(sx(r.x[k]) - hover.x); if (dd < d) { d = dd; best = k; } }
        if (best >= 0) {
          ctx.strokeStyle = ink; ctx.lineWidth = 2; line(ctx, sx(r.x[best]), sy(0), sx(r.x[best]), sy(r.alturas[best])); ctx.lineWidth = 1;
          return { x: sx(r.x[best]), y: sy(r.alturas[best]), html: `réplica ${best + 1}<br>x = ${fmt(r.x[best])}<br>f(x) = ${fmt(r.alturas[best])}<br>área = ${fmt(r.areas[best])}` };
        }
      }
    },
  },
  convergencia: {
    title: 'Convergencia de la estimación',
    note: (r) => `Estimación acumulada después de n réplicas (eje logarítmico). La banda es el IC 95%; se estrecha como 1/√n alrededor del valor exacto ${fmt(r.exacta)}.`,
    legend: [['', coral, 'Estimación con n réplicas'], ['box', 'rgba(190,67,45,.16)', 'IC 95%'], ['dash', ink, 'Valor exacto']],
    draw(ctx, w, h, r, t = 1, hover) {
      const tr = r.trayectoria, cut = Math.max(2, Math.ceil(tr.length * t)), pts = tr.slice(0, cut);
      const tail = tr.filter(([n]) => n >= Math.min(10, r.replicas));
      const yr = range([...tail.flatMap(([, m, e]) => [m - e, m + e]), r.exacta]);
      const { sx, sy } = axes(ctx, w, h, { x: [1, Math.max(10, r.replicas)], y: yr, logX: true, xLabel: 'n (réplicas)', yLabel: 'Î' });
      ctx.save(); ctx.beginPath(); ctx.rect(58, 0, w, h - 32); ctx.clip();
      ctx.beginPath();
      pts.forEach(([n, m, e], k) => (k ? ctx.lineTo(sx(n), sy(m + e)) : ctx.moveTo(sx(n), sy(m + e))));
      [...pts].reverse().forEach(([n, m, e]) => ctx.lineTo(sx(n), sy(m - e)));
      ctx.fillStyle = 'rgba(190,67,45,.16)'; ctx.fill();
      ctx.setLineDash([6, 4]); ctx.strokeStyle = ink; line(ctx, sx(1), sy(r.exacta), sx(Math.max(10, r.replicas)), sy(r.exacta)); ctx.setLineDash([]);
      path(ctx, pts.map(([n, m]) => [n, m]), sx, sy); ctx.strokeStyle = coral; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
      ctx.restore();
      if (hover) {
        let best = pts[0];
        for (const p of pts) if (Math.abs(sx(p[0]) - hover.x) < Math.abs(sx(best[0]) - hover.x)) best = p;
        ctx.fillStyle = coral; ctx.beginPath(); ctx.arc(sx(best[0]), sy(best[1]), 4, 0, 7); ctx.fill();
        return { x: sx(best[0]), y: sy(best[1]), html: `n = ${integer.format(best[0])}<br>Î = ${fmt(best[1])}<br>± ${fmt(best[2])}` };
      }
    },
  },
  error: {
    title: 'Error contra tamaño de muestra',
    note: () => 'Ejes logarítmicos. Una recta con pendiente −1/2 indica que el error cae como 1/√N, la velocidad teórica de Monte Carlo.',
    legend: [['', coral, 'Error absoluto |Î − I|'], ['', ink, 'Error estándar s/√N'], ['dash', muted, 'Referencia ∝ 1/√N']],
    draw(ctx, w, h, r, t = 1, hover) {
      const rows = r.convergencia, vals = rows.flatMap((c) => [c.error_absoluto, c.error_estandar]).filter((v) => v > 0);
      if (!vals.length) { ctx.fillStyle = muted; ctx.font = '13px Geist, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Error cero: la función es constante.', w / 2, h / 2); return; }
      const lo = 10 ** Math.floor(Math.log10(Math.min(...vals))), hi = 10 ** Math.ceil(Math.log10(Math.max(...vals)));
      const { sx, sy } = axes(ctx, w, h, { x: [rows[0].n, rows[rows.length - 1].n], y: [lo, hi], logX: true, logY: true, pad: { l: 58, r: 22, t: 14, b: 32 }, xLabel: 'N', yLabel: 'error' });
      const ref = rows[0].error_estandar;
      if (ref > 0) { ctx.setLineDash([5, 4]); ctx.strokeStyle = muted; line(ctx, sx(rows[0].n), sy(ref), sx(rows[rows.length - 1].n), sy(ref * Math.sqrt(rows[0].n / rows[rows.length - 1].n))); ctx.setLineDash([]); }
      const k = Math.max(1, Math.ceil(rows.length * t));
      const series = [['error_estandar', ink], ['error_absoluto', coral]];
      for (const [key, color] of series) {
        const pts = rows.slice(0, k).filter((c) => c[key] > 0);
        ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 1.5;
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
    legend: [['box', 'rgba(190,67,45,.55)', 'Réplicas por intervalo'], ['', coral, 'Promedio (estimación)'], ['dash', ink, 'Valor exacto']],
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
        ctx.fillStyle = hover && hover.x >= x0 && hover.x < x1 ? coral : 'rgba(190,67,45,.55)';
        ctx.fillRect(x0 + 0.5, sy(0) - hh, Math.max(1, x1 - x0 - 1), hh);
      });
      ctx.strokeStyle = coral; ctx.lineWidth = 2; line(ctx, sx(r.estimacion), sy(0), sx(r.estimacion), 14); ctx.lineWidth = 1;
      ctx.setLineDash([6, 4]); ctx.strokeStyle = ink; line(ctx, sx(r.exacta), sy(0), sx(r.exacta), 14); ctx.setLineDash([]);
      if (hover) {
        const k = Math.floor((hover.x - sx(lo)) / (sx(lo + width) - sx(lo)));
        if (k >= 0 && k < bins) return { x: sx(lo + (k + 0.5) * width), y: sy(counts[k]), html: `[${fmt(lo + k * width, 3)}, ${fmt(lo + (k + 1) * width, 3)})<br>${integer.format(counts[k])} réplicas` };
      }
    },
  },
};

const chartButtons = document.querySelectorAll('[data-chart]');
for (const b of chartButtons) b.onclick = () => { chart = b.dataset.chart; showChart(); };

function showChart() {
  if (!result) return;
  for (const b of chartButtons) b.setAttribute('aria-pressed', String(b.dataset.chart === chart));
  const c = charts[chart];
  $('chart-title').textContent = c.title;
  $('chart-note').textContent = c.note(result);
  $('chart').setAttribute('aria-label', `${c.title}. ${c.note(result)}`);
  $('legend').innerHTML = c.legend.map(([cls, color, label]) =>
    `<span><i class="${cls}" style="${cls === 'box' ? 'background' : 'border-color'}:${color}"></i>${label}</span>`).join('');
  $('tip').hidden = true;
  cancelAnimationFrame(frame);
  if (motion.matches) return render(1);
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
    el.style.left = `${Math.min(Math.max(tip.x, 70), w - 70)}px`;
    el.style.top = `${Math.max(tip.y, 70)}px`;
  } else el.hidden = true;
}

$('chart').addEventListener('pointermove', (e) => {
  if (!result) return;
  cancelAnimationFrame(frame);
  const box = e.currentTarget.getBoundingClientRect();
  render(1, { x: e.clientX - box.left, y: e.clientY - box.top });
});
$('chart').addEventListener('pointerleave', () => result && render(1));

let resizeTimer;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { refresh(); if (result) render(1); }, 120);
});

coefInputs();
refresh();
