/*
 * Homework 9 page: sample paths of a simulated Poisson process, empirical against theoretical
 * distributions of interarrival and arrival times, and the line and the parabola of least squares
 * with their R². Needs poisson.js and parabola.js.
 */
(() => {
  const P = window.PoissonLab;
  const Q = window.ParabolaLab;
  if (!P || !Q) return;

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
  const tiny = (v) => (Math.abs(v) < 1e-12 ? '0' : fmt(v, 2));
  const int = (v) => v.toLocaleString('en-US');
  const tiles = (rows) => rows.map(([label, value, note]) => `<div class="stat-tile"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-note">${note}</span></div>`).join('');
  const table = (head, rows) => `<div class="table-scroll"><table class="data-table data-table--compact"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;
  // "a + b x + c x²" with the signs absorbed in the operators.
  const term = (v, suffix) => `${v < 0 ? '−' : '+'} ${fmt(Math.abs(v))}${suffix}`;
  const polynomial = (left, a, b, c = null) => `${left} = ${fmt(a)} ${term(b, ' x')}${c === null ? '' : ` ${term(c, ' x²')}`}`;

  // Validated categorical order (same palette as the previous homework).
  const COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#e87ba4', '#8a63d2', '#c9a227'];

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
  const tip = (node, html) => {
    node.addEventListener('pointermove', (event) => showTip(event, html));
    node.addEventListener('pointerleave', hideTip);
  };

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

  const frame = (container, { x: [x0, x1], y: [y0, y1], xLabel, yLabel, height = null }) => {
    container.innerHTML = '';
    const wide = container.clientWidth > 640;
    const width = wide ? 900 : 560;
    const h = height ?? (wide ? 340 : 300);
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
  // Smooth curve y = f(x) across the x-range of the frame.
  const curve = (F, f, color, extra = {}) => {
    const d = [];
    for (let k = 0; k <= 300; k += 1) {
      const x = F.x0 + ((F.x1 - F.x0) * k) / 300;
      d.push(`${k ? 'L' : 'M'}${F.sx(x).toFixed(1)},${F.sy(f(x)).toFixed(1)}`);
    }
    return el('path', { d: d.join(''), class: 'chart-line', stroke: color, 'pointer-events': 'none', ...extra }, F.g);
  };
  // Density histogram of the values with a theoretical density on top.
  const histogram = (container, values, { x1, pdf, xLabel, label }) => {
    const bins = 50;
    const w = x1 / bins;
    const counts = new Array(bins).fill(0);
    for (const v of values) if (v < x1) counts[Math.floor(v / w)] += 1;
    const n = values.length;
    let top = 0;
    for (let k = 0; k <= 200; k += 1) top = Math.max(top, pdf((x1 * k) / 200));
    top = Math.max(top, ...counts.map((c) => c / (n * w))) * 1.1;
    const F = frame(container, { x: [0, x1], y: [0, top], xLabel, yLabel: 'density' });
    counts.forEach((c, k) => {
      if (!c) return;
      const y = c / (n * w);
      const bar = el('rect', { x: F.sx(k * w) + 0.5, y: F.sy(y), width: Math.max(0.5, F.sx(w) - F.sx(0) - 1), height: F.sy(0) - F.sy(y), class: 'chart-bar--muted' }, F.g);
      tip(bar, `<strong>${fix(k * w, 2)} – ${fix((k + 1) * w, 2)}</strong>${int(c)} of ${int(n)} values<br>empirical density ${fix(y, 3)}<br>theoretical ${fix(pdf((k + 0.5) * w), 3)}`);
    });
    curve(F, pdf, COLORS[0]);
    legend(container, [['simulated', '#cdb4df'], [label, COLORS[0]]]);
  };

  // ================================================================ Exercise 1.A: Poisson process
  const poissonForm = $('[data-poisson-form]');
  const M = 2000;
  const K = 20;
  const KS_CRITICAL = 1.36 / Math.sqrt(M); // 5% critical value of the KS distance for M values
  let seed = 9;
  let sim = null;

  const renderArrival = () => {
    const { lambda } = sim;
    const k = Number($('[name="k"]').value);
    const T = P.arrivals(sim, k);
    const d = P.ks(T, (t) => P.erlangCdf(t, k, lambda));
    histogram($('[data-chart="arrival"]'), T, {
      x1: (k + 4.5 * Math.sqrt(k) + 1) / lambda,
      pdf: (t) => P.erlangPdf(t, k, lambda),
      xLabel: `time of arrival number ${k} (minutes)`,
      label: `Erlang(${k}, λ = ${lambda}) density`
    });
    $('[data-arrival-note]').textContent = `Kolmogorov–Smirnov distance between the ${int(M)} simulated values of T_${k} and the Erlang(${k}, ${lambda}) CDF: ${fix(d, 4)}, against a 5% critical value of ${fix(KS_CRITICAL, 3)}.`;
  };

  const renderPoisson = () => {
    const lambda = Number($('[name="lambda"]', poissonForm).value);
    sim = P.simulate(lambda, M, K, 0.002, seed);

    // Sample paths of the counting process N(t).
    {
      const H = 10 / lambda;
      const container = $('[data-chart="paths"]');
      const F = frame(container, { x: [0, H], y: [0, 16], xLabel: 'time t (minutes)', yLabel: 'arrivals N(t)', height: 280 });
      curve(F, (t) => lambda * t, '#8a8a8a', { 'stroke-dasharray': '5 4' });
      for (let m = 0; m < 5; m += 1) {
        let d = `M${F.sx(0)},${F.sy(0)}`;
        let level = 0;
        for (let k = 0; k < K; k += 1) {
          const t = sim.times[m * K + k];
          if (t > H) break;
          d += `H${F.sx(t).toFixed(1)}V${F.sy(level + 1).toFixed(1)}`;
          level += 1;
        }
        d += `H${F.sx(H)}`;
        el('path', { d, class: 'chart-line', stroke: COLORS[m], 'stroke-width': 1.8 }, F.g);
      }
      legend(container, [['five simulated paths', COLORS[0]], ['E[N(t)] = λt', '#8a8a8a']]);
    }

    // Interarrival times: all K per path are i.i.d. Exp(lambda) in theory, so they are pooled.
    const all = Float64Array.from({ length: M * K }, (_, i) => sim.times[i] - (i % K ? sim.times[i - 1] : 0));
    const S = P.summary(all);
    const beyond1 = all.filter((x) => x > 1 / lambda);
    histogram($('[data-chart="inter"]'), all, {
      x1: 5 / lambda,
      pdf: (t) => P.expPdf(t, lambda),
      xLabel: 'interarrival time X (minutes)',
      label: `Exp(λ = ${lambda}) density`
    });
    $('[data-inter-tiles]').innerHTML = tiles([
      ['Interarrival times', int(all.length), `${int(M)} paths × ${K} gaps`],
      ['Mean', fix(S.mean, 4), `theory 1/λ = ${fix(1 / lambda, 4)}`],
      ['Variance', fix(S.variance, 4), `theory 1/λ² = ${fix(1 / lambda ** 2, 4)}`],
      ['KS distance to Exp(λ)', fix(P.ks(all, (t) => P.expCdf(t, lambda)), 4), `5% critical value ${fix(1.36 / Math.sqrt(all.length), 4)}`],
      ['Correlation of X₁ and X₂', fix(P.correlation(P.interarrivals(sim, 1), P.interarrivals(sim, 2)), 3), 'theory 0 (independent)'],
      ['P(X &gt; 2/λ | X &gt; 1/λ)', fix(beyond1.filter((x) => x > 2 / lambda).length / beyond1.length, 3), `memoryless: P(X &gt; 1/λ) = e⁻¹ = ${fix(Math.exp(-1), 3)}`]
    ]);

    // Arrival times T_k for several k.
    $('[data-arrival-table]').innerHTML = table(['k', 'Mean of T<sub>k</sub>', 'k/λ', 'Variance of T<sub>k</sub>', 'k/λ²', 'KS to Erlang(k, λ)', 'KS of X<sub>k</sub> to Exp(λ)'], [1, 2, 3, 5, 10, 20].map((k) => {
      const T = P.arrivals(sim, k);
      const s = P.summary(T);
      const dT = P.ks(T, (t) => P.erlangCdf(t, k, lambda));
      const dX = P.ks(P.interarrivals(sim, k), (t) => P.expCdf(t, lambda));
      const mark = (d) => (d < KS_CRITICAL ? fix(d, 4) : `<strong>${fix(d, 4)}</strong>`);
      return [k, fix(s.mean, 3), fix(k / lambda, 3), fix(s.variance, 3), fix(k / lambda ** 2, 3), mark(dT), mark(dX)];
    }));
    renderArrival();
  };
  poissonForm.addEventListener('submit', (event) => event.preventDefault());
  $('[name="lambda"]', poissonForm).addEventListener('change', renderPoisson);
  $('[name="k"]').addEventListener('change', renderArrival);
  $('[data-poisson-run]').addEventListener('click', () => { seed += 1; renderPoisson(); });
  renderPoisson();

  // ================================================================ Exercise 2: the parabola
  const form = $('[data-data-form]');
  let lastId = 'hours';
  let S = null;

  const loadDataset = () => {
    const select = $('[name="dataset"]', form);
    const error = $('[data-data-error]');
    error.hidden = true;
    if (select.value === 'custom') {
      try {
        const { names, xs, ys } = Q.parseCsv($('[name="csv"]', form).value);
        S = { xs, ys, xName: names[0], yName: names[1], title: 'My own data', model: 'Data pasted in the box above.' };
      } catch (e) {
        error.textContent = `${e.message} The previous dataset is still shown.`;
        error.hidden = false;
        select.value = lastId;
        return false;
      }
    } else {
      const D = Q.DATASETS.find((d) => d.id === select.value);
      S = { ...D, ...D.data() };
    }
    lastId = select.value;
    S.A = Q.analyse(S.xs, S.ys);
    return true;
  };

  const renderParabola = () => {
    const { xs, ys, xName, yName, A } = S;
    const { line, parabola } = A;
    $('[data-model]').innerHTML = `<strong>${esc(S.title)}</strong><p>${esc(S.model)}</p>`;
    $('[data-fits]').innerHTML = table(['Model', 'Equation', 'Residual sum of squares', 'R²'], [
      ['Line', polynomial('ŷ', line.a, line.b), fmt(line.sse), fix(A.R2lin, 4)],
      ['Parabola', polynomial('ŷ', parabola.a, parabola.b, parabola.c), fmt(parabola.sse), fix(A.R2quad, 4)]
    ]);
    $('[data-r2-tiles]').innerHTML = tiles([
      ['r² (Pearson, squared)', fix(A.r * A.r, 4), `r = ${fix(A.r, 4)}, equal to R² of the line`],
      ['R² of the parabola', fix(A.R2quad, 4), `gain over the line: ${fix(A.gap, 4)}`],
      ['r(y, ŷ)² of the parabola', fix(A.ryyhat2, 4), 'always equal to its R²'],
      ['Adjusted R² of the parabola', fix(A.adjusted, 4), `penalty for the extra term, n = ${int(A.n)}`],
      ['Gain from the formula', fix(A.gapFormula, 4), 'ĉ² ‖ũ‖² / SST'],
      ['Covariance of e and ũ', tiny(A.covResidualSquare), 'zero exactly when ĉ = 0']
    ]);
    const container = $('[data-chart="fit"]');
    const F = frame(container, { x: padded(xs), y: padded(ys), xLabel: xName, yLabel: yName, height: container.clientWidth > 640 ? 420 : 340 });
    xs.forEach((x, i) => {
      const dot = el('circle', { cx: F.sx(x), cy: F.sy(ys[i]), r: xs.length > 60 ? 3 : 4.5, fill: COLORS[0], 'fill-opacity': 0.5 }, F.g);
      tip(dot, `<strong>${esc(xName)}: ${fmt(x, 6)}<br>${esc(yName)}: ${fmt(ys[i], 6)}</strong>line: ${fmt(line.a + line.b * x)}<br>parabola: ${fmt(parabola.a + parabola.b * x + parabola.c * x * x)}`);
    });
    curve(F, (x) => line.a + line.b * x, COLORS[1], { 'stroke-width': 2.5 });
    curve(F, (x) => parabola.a + parabola.b * x + parabola.c * x * x, COLORS[2], { 'stroke-width': 2.5 });
    legend(container, [[`line, R² = ${fix(A.R2lin, 3)}`, COLORS[1]], [`parabola, R² = ${fix(A.R2quad, 3)}`, COLORS[2]]]);
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    $('[name="dataset"]', form).value = 'custom';
    if (loadDataset()) renderParabola();
  });
  $('[name="dataset"]', form).addEventListener('change', () => { if (loadDataset()) renderParabola(); });

  $('[data-overview]').innerHTML = table(['Dataset', 'n', 'r²', 'R² parabola', 'r(y, ŷ)²', 'Gain', 'ĉ', 'Adjusted R²'], Q.DATASETS.map((D) => {
    const { xs, ys } = D.data();
    const A = Q.analyse(xs, ys);
    return [esc(D.title), int(A.n), fix(A.r * A.r, 4), fix(A.R2quad, 4), fix(A.ryyhat2, 4), fix(A.gap, 4), tiny(A.parabola.c), fix(A.adjusted, 4)];
  }));

  loadDataset();
  renderParabola();
})();
