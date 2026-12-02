/*
 * Homework 8 page: the two regression lines of any dataset, the check r = ±√(b b′) and an
 * independent pair against a dependent but uncorrelated one. Needs correlation.js.
 */
(() => {
  const L = window.CorrelationLab;
  if (!L) return;

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const minus = (s) => s.replace(/-/g, '−');
  const fmt = (v, digits = 4) => {
    if (!Number.isFinite(v)) return '—';
    if (v !== 0 && (Math.abs(v) < 1e-4 || Math.abs(v) >= 1e7)) return minus(v.toExponential(digits - 1).replace('e+', 'e'));
    if (Math.abs(v) >= 10000) return minus(Math.round(v).toLocaleString('en-US'));
    const r = Number(v.toPrecision(digits));
    return Object.is(r, -0) ? '0' : minus(String(r));
  };
  const fix = (v, d = 3) => {
    if (!Number.isFinite(v)) return '—';
    const s = v.toFixed(d);
    return Number(s) === 0 ? (0).toFixed(d) : minus(s);
  };
  const tiny = (v) => (v === 0 ? '0' : minus(v.toExponential(1)));
  const pct = (v, d = 1) => `${(100 * v).toFixed(d)}%`;
  const int = (v) => v.toLocaleString('en-US');
  const tiles = (rows) => rows.map(([label, value, note]) => `<div class="stat-tile"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-note">${note}</span></div>`).join('');
  const table = (head, rows) => `<div class="table-scroll"><table class="data-table data-table--compact"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  // "a + b x" with the sign of b absorbed in the operator.
  const equation = (left, a, b, right) => `${left} = ${fmt(a)} ${b < 0 ? '−' : '+'} ${fmt(Math.abs(b))} ${right}`;

  // Validated categorical order (same palette as the previous homework).
  const COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#e87ba4', '#8a63d2', '#c9a227'];
  const [POINTS, LINE_Y, LINE_X] = COLORS;

  // ---------------------------------------------------------------- chart helpers
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const el = (name, attributes = {}, parent = null) => {
    const element = document.createElementNS(SVG_NS, name);
    for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
    if (parent) parent.append(element);
    return element;
  };
  const tooltip = document.createElement('div');
  tooltip.className = 'chart-tooltip';
  tooltip.hidden = true;
  document.body.append(tooltip);
  const showTip = (event, html) => {
    tooltip.innerHTML = html;
    tooltip.hidden = false;
    tooltip.style.left = `${Math.min(event.clientX + 12, window.innerWidth - 240)}px`;
    tooltip.style.top = `${event.clientY + 12}px`;
  };
  const hideTip = () => { tooltip.hidden = true; };

  const niceTicks = (lo, hi, count = 5) => {
    const raw = (hi - lo) / count;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((f) => f * power).find((s) => s >= raw * (1 - 1e-9));
    const ticks = [];
    for (let k = Math.ceil(lo / step - 1e-9); k * step <= hi + step * 1e-9; k += 1) ticks.push(k === 0 ? 0 : k * step);
    return ticks;
  };
  const padded = (values, pad = 0.07) => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of values) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    return [lo - pad * (hi - lo), hi + pad * (hi - lo)];
  };

  const legend = (container, items) => {
    const box = document.createElement('div');
    box.className = 'chart-legend';
    box.innerHTML = items.map(([name, color]) => `<span class="chart-legend-item"><span class="chart-swatch" style="background:${color}"></span>${esc(name)}</span>`).join('');
    container.prepend(box);
  };

  const frame = (container, { x: [x0, x1], y: [y0, y1], xLabel, yLabel, small = false }) => {
    container.innerHTML = '';
    const wide = !small && container.clientWidth > 640;
    const width = wide ? 900 : small ? 420 : 560;
    const h = wide ? 440 : small ? 290 : 380;
    const plot = { x: 66, y: 12, w: width - 80, h: h - 56 };
    const sx = (v) => plot.x + ((v - x0) / (x1 - x0)) * plot.w;
    const sy = (v) => plot.y + plot.h - ((v - y0) / (y1 - y0)) * plot.h;
    const svg = el('svg', { viewBox: `0 0 ${width} ${h}`, class: 'chart-svg', role: 'img', 'aria-label': `${yLabel} against ${xLabel}` }, container);
    const axis = el('g', { class: 'chart-axis' }, svg);
    niceTicks(y0, y1, 5).forEach((v) => {
      el('line', { x1: plot.x, x2: plot.x + plot.w, y1: sy(v), y2: sy(v), class: 'chart-gridline' }, axis);
      el('text', { x: plot.x - 8, y: sy(v) + 4, 'text-anchor': 'end' }, axis).textContent = fmt(v);
    });
    el('line', { x1: plot.x, x2: plot.x + plot.w, y1: plot.y + plot.h, y2: plot.y + plot.h, class: 'chart-baseline' }, axis);
    niceTicks(x0, x1, wide ? 9 : 5).forEach((v) => {
      el('text', { x: sx(v), y: plot.y + plot.h + 16, 'text-anchor': 'middle' }, axis).textContent = fmt(v, 5);
    });
    el('text', { x: plot.x + plot.w / 2, y: h - 4, 'text-anchor': 'middle', class: 'chart-label' }, axis).textContent = xLabel;
    el('text', { x: 12, y: plot.y + plot.h / 2, 'text-anchor': 'middle', class: 'chart-label', transform: `rotate(-90 12 ${plot.y + plot.h / 2})` }, axis).textContent = yLabel;
    const id = `clip-${Math.random().toString(36).slice(2)}`;
    el('rect', { x: plot.x, y: plot.y, width: plot.w, height: plot.h }, el('clipPath', { id }, el('defs', {}, svg)));
    return { svg, g: el('g', { 'clip-path': `url(#${id})` }, svg), sx, sy, plot, x0, x1, y0, y1 };
  };

  const segment = (F, ax, ay, bx, by, attributes) => el('line', { x1: F.sx(ax), y1: F.sy(ay), x2: F.sx(bx), y2: F.sy(by), ...attributes }, F.g);
  // y = a + b x, drawn across the x-range; x = a1 + b1 y, drawn across the y-range.
  const lineYonX = (F, a, b, color, extra = {}) => segment(F, F.x0, a + b * F.x0, F.x1, a + b * F.x1, { class: 'chart-line', stroke: color, ...extra });
  const lineXonY = (F, a1, b1, color, extra = {}) => segment(F, a1 + b1 * F.y0, F.y0, a1 + b1 * F.y1, F.y1, { class: 'chart-line', stroke: color, ...extra });
  const points = (F, xs, ys, { radius = 4, opacity = 0.55, tip = null } = {}) => xs.forEach((x, i) => {
    const dot = el('circle', { cx: F.sx(x), cy: F.sy(ys[i]), r: radius, fill: POINTS, 'fill-opacity': opacity }, F.g);
    if (!tip) return;
    dot.addEventListener('pointermove', (event) => showTip(event, tip(x, ys[i], i)));
    dot.addEventListener('pointerleave', hideTip);
  });

  // ================================================================ 1. the dataset and its two lines
  const form = $('[data-data-form]');
  let S = null; // the current dataset with its analysis
  let lastId = 'firewall';

  const loadDataset = () => {
    const select = $('[name="dataset"]', form);
    const error = $('[data-data-error]');
    error.hidden = true;
    let next;
    if (select.value === 'custom') {
      try {
        const { names, xs, ys } = L.parseCsv($('[name="csv"]', form).value);
        next = { xs, ys, xName: names[0], yName: names[1], title: 'My own data', model: 'Data pasted in the box above.' };
      } catch (e) {
        error.textContent = `${e.message} The previous dataset is still shown.`;
        error.hidden = false;
        select.value = lastId;
        return false;
      }
    } else {
      const D = L.DATASETS.find((d) => d.id === select.value);
      next = { ...D, ...D.data() };
    }
    lastId = select.value;
    S = { ...next, A: L.analyse(next.xs, next.ys) };
    return true;
  };

  const drawScatter = () => {
    const { xs, ys, xName, yName, A } = S;
    const container = $('[data-chart="scatter"]');
    const F = frame(container, { x: padded(xs), y: padded(ys), xLabel: xName, yLabel: yName });
    const mode = $('[name="errors"]', form).value;
    const stick = { 'stroke-width': 1, 'stroke-opacity': 0.6 };
    if (mode === 'vertical') xs.forEach((x, i) => segment(F, x, ys[i], x, A.a + A.b * x, { stroke: LINE_Y, ...stick }));
    if (mode === 'horizontal') xs.forEach((x, i) => segment(F, x, ys[i], A.a1 + A.b1 * ys[i], ys[i], { stroke: LINE_X, ...stick }));
    points(F, xs, ys, {
      tip: (x, y) => `<strong>${esc(xName)}: ${fmt(x, 6)}<br>${esc(yName)}: ${fmt(y, 6)}</strong>predicted y: ${fmt(A.a + A.b * x)}, error ${fmt(y - A.a - A.b * x)}<br>predicted x: ${fmt(A.a1 + A.b1 * y)}, error ${fmt(x - A.a1 - A.b1 * y)}`
    });
    lineYonX(F, A.a, A.b, LINE_Y, { 'stroke-width': 2.5 });
    lineXonY(F, A.a1, A.b1, LINE_X, { 'stroke-width': 2.5 });
    const centre = el('circle', { cx: F.sx(A.mx), cy: F.sy(A.my), r: 6, fill: '#111111', stroke: '#ffffff', 'stroke-width': 2 }, F.g);
    centre.addEventListener('pointermove', (event) => showTip(event, `<strong>Centre of mass</strong>x̄ = ${fmt(A.mx)}, ȳ = ${fmt(A.my)}`));
    centre.addEventListener('pointerleave', hideTip);
    legend(container, [['y on x: ŷ = a + b x', LINE_Y], ['x on y: x̂ = a′ + b′ y', LINE_X], ['centre of mass (x̄, ȳ)', '#111111']]);
  };

  const describe = (A) => {
    const size = Math.abs(A.r);
    const strength = size < 0.1 ? 'practically no linear relationship' : `a ${size < 0.3 ? 'weak' : size < 0.6 ? 'moderate' : size < 0.9 ? 'strong' : 'very strong'} ${A.r > 0 ? 'increasing' : 'decreasing'} linear relationship`;
    const shape = size > 0.999 ? 'The two lines practically coincide, because the points are almost exactly aligned.'
      : size < 0.1 ? 'The two lines are almost perpendicular and parallel to the axes: each variable is predicted by little more than its own mean.'
        : 'The two lines are different and cross at the centre of mass.';
    return `r = ${fix(A.r, 4)}: ${strength}. The line of y on x explains ${pct(A.r * A.r)} of the variance of y. ${shape}`;
  };

  const renderDataset = () => {
    const { A, title, model, xName, yName } = S;
    $('[data-model]').innerHTML = `<strong>${esc(title)}</strong><p>${esc(model)}</p>`;
    $('[data-moments]').innerHTML = table(['Quantity', `x: ${esc(xName)}`, `y: ${esc(yName)}`], [
      ['Mean', fmt(A.mx), fmt(A.my)],
      ['Standard deviation', fmt(A.sx), fmt(A.sy)],
      ['Sum of squares S<sub>xx</sub>, S<sub>yy</sub>', fmt(A.sxx), fmt(A.syy)]
    ]);
    $('[data-line-tiles]').innerHTML = tiles([
      ['Observations n', int(A.n), `S<sub>xy</sub> = ${fmt(A.sxy)}`],
      ['Covariance s<sub>xy</sub>', fmt(A.cov), 'in units of x times units of y'],
      ['Correlation r', fix(A.r, 4), 'no units, between −1 and 1'],
      ['R² = r²', fix(A.r * A.r, 4), 'explained share of the variance']
    ]);
    $('[data-lines]').innerHTML = table(['Line', 'Slope', 'Intercept', 'Equation', 'Minimum sum of squares'], [
      ['y on x', `b = ${fmt(A.b)}`, `a = ${fmt(A.a)}`, equation('ŷ', A.a, A.b, 'x'), fmt(A.sseY)],
      ['x on y', `b′ = ${fmt(A.b1)}`, `a′ = ${fmt(A.a1)}`, equation('x̂', A.a1, A.b1, 'y'), fmt(A.sseX)]
    ]);
    $('[data-comment]').textContent = describe(A);
    $('[data-check-tiles]').innerHTML = tiles([
      ['Slopes b and b′', `${fmt(A.b)} and ${fmt(A.b1)}`, 'from the two regressions'],
      ['Product b · b′', fmt(A.b * A.b1, 6), 'must equal r²'],
      ['Signed geometric mean', fix(A.g, 8), `${A.b < 0 ? '−' : '+'}√(b · b′)`],
      ['r from the z-scores', fix(A.r, 8), `difference: ${tiny(A.gap)}`]
    ]);
    drawScatter();
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    $('[name="dataset"]', form).value = 'custom';
    if (loadDataset()) renderDataset();
  });
  $('[name="dataset"]', form).addEventListener('change', () => { if (loadDataset()) renderDataset(); });
  $('[name="errors"]', form).addEventListener('change', drawScatter);

  // ================================================================ 2. the identity on every dataset
  $('[data-overview]').innerHTML = table(['Dataset', 'n', 'b', 'b′', 'b · b′', '±√(b · b′)', 'r', 'difference'], L.DATASETS.map((D) => {
    const { xs, ys } = D.data();
    const A = L.analyse(xs, ys);
    return [esc(D.title), int(A.n), fmt(A.b), fmt(A.b1), fmt(A.b * A.b1), fix(A.g, 6), fix(A.r, 6), tiny(A.gap)];
  }));
  let stressSeed = 1;
  const renderStress = () => {
    const T = L.stressTest(1000, stressSeed);
    $('[data-stress-tiles]').innerHTML = tiles([
      ['Random datasets', int(T.count), 'n from 3 to 200, units from 10⁻³ to 10³'],
      ['Largest |r − (±√(b b′))|', tiny(T.maxGap), 'floating-point rounding only'],
      ['Datasets with r &lt; 0', int(T.negative), 'here the root needs the minus sign'],
      ['Largest product b · b′', fix(T.maxProduct, 4), 'never above 1']
    ]);
  };
  $('[data-stress-run]').addEventListener('click', () => { stressSeed += 1; renderStress(); });
  renderStress();

  // ================================================================ 3. an independent and a dependent pair
  L.JOINTS.forEach((J, k) => {
    const { xs, ys } = L.sampleJoint(J, 1000, 500 + k);
    const figure = document.createElement('figure');
    figure.className = 'chart';
    figure.innerHTML = `<figcaption><strong>${esc(J.title)}</strong>${esc(J.rule)}; r = ${fix(L.pearson(xs, ys))}</figcaption><div></div>`;
    $('[data-joints]').append(figure);
    const F = frame(figure.lastElementChild, { x: padded(xs), y: padded(ys), xLabel: 'x', yLabel: 'y', small: true });
    points(F, xs, ys, { radius: 2, opacity: 0.4 });
    const { a, b } = L.regression(xs, ys);
    lineYonX(F, a, b, LINE_Y);
  });

  loadDataset();
  renderDataset();
})();
