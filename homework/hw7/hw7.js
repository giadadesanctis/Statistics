/*
 * Homework 7 page: sample paths and the three LLN diagnostics, counterexamples between the
 * modes of convergence, CLT scaling, dependent sequences, the base-rate problem and the
 * Beta-Binomial model with sequential updating. Needs convergence.js.
 */
(() => {
  const L = window.ConvergenceLab;
  if (!L) return;

  const $ = (selector, scope = document) => scope.querySelector(selector);
  const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (v, digits = 3) => {
    if (!Number.isFinite(v)) return '—';
    if (Math.abs(v) >= 10000) return Math.round(v).toLocaleString('en-US');
    if (v !== 0 && Math.abs(v) < 1e-3) return v.toExponential(digits - 1).replace('e-', 'e−');
    const r = Number(v.toPrecision(digits));
    return Object.is(r, -0) ? '0' : String(r);
  };
  const fix = (v, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : '—');
  const pct = (v, d = 1) => (Number.isFinite(v) ? `${(100 * v).toFixed(d)}%` : '—');
  const int = (v) => Math.round(v).toLocaleString('en-US');
  const tiles = (rows) => rows.map(([label, value, note]) => `<div class="stat-tile"><span class="stat-label">${label}</span><span class="stat-value">${value}</span><span class="stat-note">${note}</span></div>`).join('');
  const table = (head, rows) => `<div class="table-scroll"><table class="data-table data-table--compact"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join('')}</tr>`).join('')}</tbody></table></div>`;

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

  const niceTicks = (lo, hi, count = 5) => {
    const raw = (hi - lo) / count;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((f) => f * power).find((s) => s >= raw);
    const ticks = [];
    for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + step * 1e-9; t += step) ticks.push(Math.abs(t) < step * 1e-9 ? 0 : t);
    return ticks;
  };
  const logTicks = (lo, hi) => {
    const ticks = [];
    for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e += 1) {
      const t = 10 ** e;
      if (t >= lo * 0.999 && t <= hi * 1.001) ticks.push(t);
    }
    return ticks;
  };
  const tickLabel = (v) => {
    if (v >= 1000) return v >= 1e6 ? `10${'⁰¹²³⁴⁵⁶⁷⁸⁹'[Math.round(Math.log10(v))]}` : v.toLocaleString('en-US');
    if (v > 0 && v < 0.01) return `10⁻${'⁰¹²³⁴⁵⁶⁷⁸⁹'[Math.round(-Math.log10(v))]}`;
    return fmt(v);
  };

  const legend = (container, items) => {
    const box = document.createElement('div');
    box.className = 'chart-legend';
    box.innerHTML = items.map(([name, color, kind]) => `<span class="chart-legend-item"><span class="chart-swatch" style="background:${color};${kind === 'line' ? 'height:2px;opacity:.85' : ''}${kind === 'band' ? 'opacity:.3' : ''}"></span>${esc(name)}</span>`).join('');
    container.prepend(box);
  };

  // Frame with linear or logarithmic axes. Returns scales and a clipped group.
  const frame = (container, { x0, x1, y0, y1, xLog = false, yLog = false, xLabel = '', yLabel = '', height: h = null }) => {
    container.innerHTML = '';
    const wide = container.clientWidth > 640;
    const width = wide ? 900 : 560;
    const height = h ?? (wide ? 300 : 250);
    const plot = { x: 60, y: 14, w: width - 76, h: height - 58 };
    const tx = (v) => (xLog ? Math.log10(v) : v);
    const ty = (v) => (yLog ? Math.log10(v) : v);
    const sx = (v) => plot.x + ((tx(v) - tx(x0)) / (tx(x1) - tx(x0))) * plot.w;
    const sy = (v) => plot.y + plot.h - ((ty(Math.max(v, yLog ? 1e-300 : -Infinity)) - ty(y0)) / (ty(y1) - ty(y0))) * plot.h;
    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart-svg' }, container);
    const axis = el('g', { class: 'chart-axis' }, svg);
    (yLog ? logTicks(y0, y1) : niceTicks(y0, y1, 4)).forEach((v) => {
      el('line', { x1: plot.x, x2: plot.x + plot.w, y1: sy(v), y2: sy(v), class: 'chart-gridline' }, axis);
      el('text', { x: plot.x - 8, y: sy(v) + 4, 'text-anchor': 'end' }, axis).textContent = tickLabel(v);
    });
    el('line', { x1: plot.x, x2: plot.x + plot.w, y1: plot.y + plot.h, y2: plot.y + plot.h, class: 'chart-baseline' }, axis);
    (xLog ? logTicks(x0, x1) : niceTicks(x0, x1, wide ? 10 : 6)).forEach((v) => {
      el('text', { x: sx(v), y: plot.y + plot.h + 16, 'text-anchor': 'middle' }, axis).textContent = tickLabel(v);
    });
    el('text', { x: plot.x + plot.w / 2, y: height - 4, 'text-anchor': 'middle', class: 'chart-label' }, axis).textContent = xLabel;
    el('text', { x: 12, y: plot.y + plot.h / 2, 'text-anchor': 'middle', class: 'chart-label', transform: `rotate(-90 12 ${plot.y + plot.h / 2})` }, axis).textContent = yLabel;
    const id = `clip-${Math.random().toString(36).slice(2)}`;
    el('rect', { x: plot.x, y: plot.y, width: plot.w, height: plot.h }, el('clipPath', { id }, el('defs', {}, svg)));
    return { svg, g: el('g', { 'clip-path': `url(#${id})` }, svg), sx, sy, plot, width, height };
  };

  const pathD = (points, sx, sy) => points.map(([x, y], k) => `${k ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('');
  const line = (g, points, sx, sy, color, extra = {}) => el('path', { d: pathD(points, sx, sy), class: 'chart-line', stroke: color, ...extra }, g);
  const band = (g, lower, upper, sx, sy, color, opacity = 0.15) => {
    const d = `${pathD(upper, sx, sy)}${lower.slice().reverse().map(([x, y]) => `L${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('')}Z`;
    el('path', { d, fill: color, 'fill-opacity': opacity, stroke: 'none' }, g);
  };
  // Hover on a chart: f(x) returns the tooltip HTML for the data x under the pointer.
  const hover = (svg, plot, invert, f) => {
    const hit = el('rect', { x: plot.x, y: plot.y, width: plot.w, height: plot.h, class: 'chart-hit' }, svg);
    hit.addEventListener('pointermove', (event) => {
      const box = svg.getBoundingClientRect();
      const mx = (event.clientX - box.left) * (svg.viewBox.baseVal.width / box.width);
      showTip(event, f(invert(mx)));
    });
    hit.addEventListener('pointerleave', hideTip);
  };
  const logInvert = (plot, x0, x1) => (mx) => 10 ** (Math.log10(x0) + ((mx - plot.x) / plot.w) * (Math.log10(x1) - Math.log10(x0)));
  const linInvert = (plot, x0, x1) => (mx) => x0 + ((mx - plot.x) / plot.w) * (x1 - x0);

  // Log-spaced integer checkpoints 1..N.
  const checkpoints = (N, perDecade = 24) => {
    const out = new Set([1]);
    for (let e = 0; e <= Math.log10(N) * perDecade; e += 1) out.add(Math.min(N, Math.round(10 ** (e / perDecade))));
    out.add(N);
    return [...out].sort((a, b) => a - b);
  };

  // ================================================================ 1. LLN: three modes on the same paths
  const llnForm = $('[data-lln-form]');
  let llnSeed = 11;
  const renderLLN = () => {
    const key = $('[name="dist"]', llnForm).value;
    const eps = Number($('[name="eps"]', llnForm).value);
    const dist = L.DISTRIBUTIONS[key];
    const N = 5000;
    const M = 300;
    const paths = L.runningMeans(dist, M, N, llnSeed);
    const cps = checkpoints(N);
    const diag = L.pathDiagnostics(paths, dist.mu, eps * dist.sigma, cps);
    const epsAbs = eps * dist.sigma;

    // Paths.
    {
      const shown = paths.slice(0, 25);
      let lo = dist.mu - 4 * dist.sigma / Math.sqrt(3);
      let hi = dist.mu + 4 * dist.sigma / Math.sqrt(3);
      if (key === 'bernoulli') { lo = 0; hi = 0.45; }
      const { svg, g, sx, sy, plot } = frame($('[data-chart="paths"]'), { x0: 1, x1: N, y0: lo, y1: hi, xLog: true, xLabel: 'n (log scale)', yLabel: 'running mean X̄ₙ' });
      band(g, [[1, dist.mu - epsAbs], [N, dist.mu - epsAbs]], [[1, dist.mu + epsAbs], [N, dist.mu + epsAbs]], sx, sy, COLORS[2], 0.18);
      shown.forEach((row, p) => {
        const pts = cps.map((n) => [n, row[n - 1]]);
        line(g, pts, sx, sy, p === 0 ? COLORS[1] : COLORS[0], { 'stroke-opacity': p === 0 ? 1 : 0.28, 'stroke-width': p === 0 ? 2 : 1 });
      });
      el('line', { x1: plot.x, x2: plot.x + plot.w, y1: sy(dist.mu), y2: sy(dist.mu), class: 'chart-reference' }, g);
      el('text', { x: plot.x + plot.w - 4, y: sy(dist.mu) - 6, 'text-anchor': 'end', class: 'chart-reference-label' }, svg).textContent = `μ = ${fmt(dist.mu)}`;
      hover(svg, plot, logInvert(plot, 1, N), (x) => {
        const n = Math.max(1, Math.min(N, Math.round(x)));
        const vals = shown.map((r) => r[n - 1]);
        return `<strong>n = ${int(n)}</strong>highlighted path: ${fix(shown[0][n - 1], 4)}<br>range of the ${shown.length} paths: ${fix(Math.min(...vals), 3)} – ${fix(Math.max(...vals), 3)}<br>band: μ ± ${fmt(epsAbs, 3)}`;
      });
      legend($('[data-chart="paths"]'), [['one path', COLORS[1], 'line'], ['other paths', COLORS[0], 'line'], ['μ ± ε', COLORS[2], 'band']]);
    }

    // Probabilities.
    {
      const { svg, g, sx, sy, plot } = frame($('[data-chart="probs"]'), { x0: 1, x1: N, y0: 0, y1: 1.02, xLog: true, xLabel: 'n (log scale)', yLabel: 'probability' });
      const cheb = cps.map((n) => [n, Math.min(1, 1 / (n * eps * eps))]);
      line(g, cheb, sx, sy, COLORS[5], { 'stroke-dasharray': '5 4' });
      line(g, diag.map((d) => [d.n, d.inProb]), sx, sy, COLORS[0], { 'stroke-width': 2 });
      line(g, diag.map((d) => [d.n, d.asTail]), sx, sy, COLORS[1], { 'stroke-width': 2 });
      hover(svg, plot, logInvert(plot, 1, N), (x) => {
        const d = diag.reduce((best, c) => (Math.abs(Math.log(c.n / x)) < Math.abs(Math.log(best.n / x)) ? c : best));
        return `<strong>n = ${int(d.n)}</strong>P(|X̄ₙ − μ| &gt; ε) ≈ ${pct(d.inProb)}<br>P(some m ≥ n leaves the band) ≈ ${pct(d.asTail)}<br>Chebyshev bound: ${pct(Math.min(1, 1 / (d.n * eps * eps)))}`;
      });
      legend($('[data-chart="probs"]'), [['P(|X̄ₙ − μ| > ε): in probability', COLORS[0], 'line'], ['P(sup over m ≥ n of |X̄ₘ − μ| > ε): almost sure', COLORS[1], 'line'], ['Chebyshev bound σ²/(nε²)', COLORS[5], 'line']]);
    }

    // Mean squared error.
    {
      const y1 = dist.sigma ** 2 * 3;
      const y0 = (dist.sigma ** 2 / N) / 3;
      const { svg, g, sx, sy, plot } = frame($('[data-chart="mse"]'), { x0: 1, x1: N, y0, y1, xLog: true, yLog: true, xLabel: 'n (log scale)', yLabel: 'E(X̄ₙ − μ)² (log scale)' });
      line(g, cps.map((n) => [n, dist.sigma ** 2 / n]), sx, sy, COLORS[5], { 'stroke-dasharray': '5 4' });
      line(g, diag.map((d) => [d.n, d.mse]), sx, sy, COLORS[2], { 'stroke-width': 2 });
      hover(svg, plot, logInvert(plot, 1, N), (x) => {
        const d = diag.reduce((best, c) => (Math.abs(Math.log(c.n / x)) < Math.abs(Math.log(best.n / x)) ? c : best));
        return `<strong>n = ${int(d.n)}</strong>simulated MSE ${fmt(d.mse, 3)}<br>σ²/n = ${fmt(dist.sigma ** 2 / d.n, 3)}<br>RMSE ${fmt(Math.sqrt(d.mse), 3)} vs σ/√n = ${fmt(dist.sigma / Math.sqrt(d.n), 3)}`;
      });
      legend($('[data-chart="mse"]'), [['simulated mean squared error', COLORS[2], 'line'], ['σ²/n (slope −1)', COLORS[5], 'line']]);
    }

    const at = (n) => diag.find((d) => d.n >= n);
    $('[data-lln-tiles]').innerHTML = tiles([
      ['Paths simulated', int(M), `each of length ${int(N)}`],
      ['ε', fmt(epsAbs, 3), `${eps} σ around μ = ${fmt(dist.mu)}`],
      ['P(|X̄ₙ − μ| > ε), n = 100', pct(at(100).inProb), `n = 1000: ${pct(at(1000).inProb)}`],
      ['P(leave band after n = 100)', pct(at(100).asTail), `n = 1000: ${pct(at(1000).asTail)}`],
      ['MSE × n at n = 5000', fmt(at(N).mse * N, 3), `σ² = ${fmt(dist.sigma ** 2, 3)}`]
    ]);
  };
  llnForm.addEventListener('change', renderLLN);
  $('[data-lln-rerun]').addEventListener('click', () => { llnSeed += 1; renderLLN(); });

  // ================================================================ 2. counterexamples
  const renderTypewriter = () => {
    const container = $('[data-chart="typewriter"]');
    container.innerHTML = '';
    const N = 127;
    const us = [0.05, 0.18, 0.33, 0.5, 0.62, 0.77, 0.9, 0.97];
    const wide = container.clientWidth > 640;
    const width = wide ? 900 : 560;
    const labelW = 70;
    const rowH = 18;
    const top = 22;
    const height = top + us.length * rowH + 64;
    const cw = (width - labelW - 10) / N;
    const svg = el('svg', { viewBox: `0 0 ${width} ${height}`, class: 'chart-svg' }, container);
    const axis = el('g', { class: 'chart-axis' }, svg);
    // Generations k = 0..6: separators.
    for (let k = 0; k <= 7; k += 1) {
      const n = 2 ** k;
      const x = labelW + (n - 1) * cw;
      el('line', { x1: x, x2: x, y1: top - 6, y2: top + us.length * rowH, class: 'chart-gridline' }, axis);
      if (k < 7 && (2 ** k) * cw > 34) el('text',{ x: x + ((2 ** k) * cw) / 2, y: top - 8, 'text-anchor': 'middle' }, axis).textContent = `k = ${k}`;
    }
    us.forEach((u, r) => {
      const seq = L.typewriter(u, N);
      const y = top + r * rowH;
      el('text', { x: labelW - 8, y: y + rowH / 2 + 4, 'text-anchor': 'end' }, axis).textContent = `U = ${u}`;
      seq.forEach((v, i) => {
        const rect = el('rect', { x: labelW + i * cw + 0.5, y: y + 2, width: Math.max(1, cw - 1), height: rowH - 4, style: v ? `fill:${COLORS[1]}` : 'fill:var(--color-highlight);fill-opacity:.7' }, svg);
        rect.addEventListener('pointermove', (event) => showTip(event, `<strong>n = ${i + 1}, U = ${u}</strong>X<sub>n</sub>(U) = ${v}<br>generation k = ${Math.floor(Math.log2(i + 1))}, P(X<sub>n</sub> = 1) = 1/${2 ** Math.floor(Math.log2(i + 1))}`));
        rect.addEventListener('pointerleave', hideTip);
      });
    });
    // P(X_n = 1) as a step line under the raster.
    const base = top + us.length * rowH + 44;
    const hP = 34;
    el('line', { x1: labelW, x2: width - 10, y1: base, y2: base, class: 'chart-baseline' }, axis);
    const pts = [];
    for (let n = 1; n <= N; n += 1) {
      const p = 2 ** -Math.floor(Math.log2(n));
      pts.push(`${n === 1 ? 'M' : 'L'}${(labelW + (n - 1) * cw).toFixed(1)},${(base - p * hP).toFixed(1)}L${(labelW + n * cw).toFixed(1)},${(base - p * hP).toFixed(1)}`);
    }
    el('path', { d: pts.join(''), class: 'chart-line', stroke: COLORS[0] }, svg);
    el('text', { x: labelW - 8, y: base - hP / 2 + 4, 'text-anchor': 'end' }, axis).textContent = 'P(Xₙ = 1)';
    el('text', { x: width - 12, y: base + 14, 'text-anchor': 'end' }, axis).textContent = `n = 1 … ${N}`;
  };

  const renderSpike = () => {
    const ns = [1, 10, 100, 1000, 10000, 100000];
    const random = L.rng(5);
    const us = Array.from({ length: 100000 }, () => random());
    const rows = ns.map((n) => {
      let nz = 0;
      let s = 0;
      for (const u of us) { const y = L.spike(u, n); if (y) nz += 1; s += y; }
      return [`n = ${int(n)}`, fmt(1 / n, 3), pct(nz / us.length, 3), fix(s / us.length, 3), '1', int(n)];
    });
    $('[data-spike]').innerHTML = table(['', 'P(Yₙ ≠ 0) exact', 'simulated (10⁵ draws of U)', 'E Yₙ simulated', 'E Yₙ exact', 'E Yₙ² exact'], rows);
  };

  // ================================================================ 3. CLT and the √n scaling
  const cltForm = $('[data-clt-form]');
  const renderCLT = () => {
    const key = $('[name="dist"]', cltForm).value;
    const n = Number($('[name="n"]', cltForm).value);
    const alpha = Number($('[name="alpha"]', cltForm).value);
    const dist = L.DISTRIBUTIONS[key];
    const reps = 20000;
    const values = L.scaledSums(dist, n, reps, alpha, 21 + n);
    const { mean, variance } = L.meanVar(values);
    const sd = Math.sqrt(variance);
    const zValues = alpha === 0.5 ? values : L.scaledSums(dist, n, reps, 0.5, 21 + n);
    const ks = L.ksToNormal(zValues);

    const span = Math.max(4.5, 4.5 * n ** (0.5 - alpha));
    const lo = alpha === 0.5 ? -4.5 : -span;
    const hi = alpha === 0.5 ? 4.5 : span;
    const bins = 60;
    const w = (hi - lo) / bins;
    const hist = new Array(bins).fill(0);
    for (const v of values) {
      const b = Math.floor((v - lo) / w);
      if (b >= 0 && b < bins) hist[b] += 1;
    }
    const dens = hist.map((c) => c / (reps * w));
    const yMax = Math.max(0.45, ...dens) * 1.1;
    const container = $('[data-chart="clt"]');
    const { svg, g, sx, sy, plot } = frame(container, { x0: lo, x1: hi, y0: 0, y1: yMax, xLabel: `(Sₙ − nμ) / (σ n^${alpha})`, yLabel: 'density' });
    dens.forEach((d, b) => {
      el('rect', { x: sx(lo + b * w) + 0.5, y: sy(d), width: Math.max(0.5, sx(lo + (b + 1) * w) - sx(lo + b * w) - 1), height: sy(0) - sy(d), class: 'chart-bar', fill: COLORS[0], 'fill-opacity': 0.75 }, g);
    });
    const pts = [];
    for (let k = 0; k <= 300; k += 1) { const x = lo + ((hi - lo) * k) / 300; pts.push([x, L.normalPdf(x)]); }
    line(g, pts, sx, sy, COLORS[1], { 'stroke-width': 2 });
    hover(svg, plot, linInvert(plot, lo, hi), (x) => {
      const b = Math.max(0, Math.min(bins - 1, Math.floor((x - lo) / w)));
      return `<strong>x ≈ ${fix(lo + (b + 0.5) * w, 2)}</strong>histogram density ${fix(dens[b], 3)}<br>N(0,1) density ${fix(L.normalPdf(lo + (b + 0.5) * w), 3)}`;
    });
    legend(container, [[`${int(reps)} simulated values`, COLORS[0]], ['N(0, 1) density', COLORS[1], 'line']]);

    const expected = n ** (0.5 - alpha);
    $('[data-clt-tiles]').innerHTML = tiles([
      ['Sample mean', fix(mean, 3), 'centred: expected 0'],
      ['Standard deviation', fmt(sd, 3), `theory n^(1/2 − α) = ${fmt(expected, 3)}`],
      ['Behaviour as n grows', alpha < 0.5 ? 'explodes' : alpha > 0.5 ? 'collapses to 0' : 'stable', alpha === 0.5 ? 'converges in distribution to N(0,1)' : `spread × n^${fix(0.5 - alpha, 1)}`],
      ['KS distance of Zₙ from N(0,1)', fix(ks, 3), 'Berry–Esseen: order 1/√n']
    ]);
  };
  cltForm.addEventListener('change', renderCLT);

  // Spread of (S_n − nμ)/n^α against n for several α (Rademacher-like uniform distribution).
  const renderScaling = () => {
    const dist = L.DISTRIBUTIONS.uniform;
    const alphas = [0.3, 0.5, 0.7, 1];
    const ns = [1, 3, 10, 30, 100, 300, 1000, 3000];
    const container = $('[data-chart="scaling"]');
    const { svg, g, sx, sy, plot } = frame(container, { x0: 1, x1: 3000, y0: 0.01, y1: 20, xLog: true, yLog: true, xLabel: 'n (log scale)', yLabel: 'sd of (Sₙ − nμ)/(σ n^α)' });
    // The same simulated sums, divided by the different powers of n.
    const sd = ns.map((n) => Math.sqrt(L.meanVar(L.scaledSums(dist, n, 1500, 0, 100 + n)).variance));
    const sims = alphas.map((a) => ns.map((n, j) => [n, sd[j] / n ** a]));
    alphas.forEach((a, i) => {
      line(g, [[1, 1], [3000, 3000 ** (0.5 - a)]], sx, sy, COLORS[i], { 'stroke-dasharray': '5 4', 'stroke-opacity': 0.7 });
      sims[i].forEach(([n, s]) => el('circle', { cx: sx(n), cy: sy(s), r: 4, class: 'chart-dot', fill: COLORS[i] }, g));
    });
    hover(svg, plot, logInvert(plot, 1, 3000), (x) => {
      const k = ns.reduce((b, n, j) => (Math.abs(Math.log(n / x)) < Math.abs(Math.log(ns[b] / x)) ? j : b), 0);
      return `<strong>n = ${int(ns[k])}</strong>${alphas.map((a, i) => `α = ${a}: sd ${fmt(sims[i][k][1], 3)} (theory ${fmt(ns[k] ** (0.5 - a), 3)})`).join('<br>')}`;
    });
    legend(container, alphas.map((a, i) => [`α = ${a}${a === 0.5 ? ' (CLT)' : a === 1 ? ' (sample mean, LLN)' : ''}`, COLORS[i]]));
  };

  const renderKS = () => {
    const ns = [1, 2, 5, 10, 30, 100, 500];
    const keys = Object.keys(L.DISTRIBUTIONS);
    const rows = keys.map((key) => [esc(L.DISTRIBUTIONS[key].label), ...ns.map((n) => fix(L.ksToNormal(L.scaledSums(L.DISTRIBUTIONS[key], n, 4000, 0.5, 300 + n)), 3))]);
    rows.push(['Monte Carlo noise floor (4,000 values from N(0,1))', ...ns.map(() => '≈ 0.014')]);
    $('[data-ks]').innerHTML = table(['Distribution of Xᵢ', ...ns.map((n) => `n = ${n}`)], rows);
  };

  // ================================================================ 4. dependence
  const depForm = $('[data-dep-form]');
  const renderDep = () => {
    const rho = Number($('[name="rho"]', depForm).value);
    const ns = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];
    const reps = 3000;
    const sims = ns.map((n) => {
      const means = L.ar1Means(rho, n, reps, 400 + n);
      const v = L.meanVar(means).variance;
      const naive = 1.959964 / Math.sqrt(n);
      const exact = L.ar1VarMean(rho, n);
      const right = 1.959964 * Math.sqrt(exact);
      let covN = 0;
      let covR = 0;
      for (const m of means) { if (Math.abs(m) <= naive) covN += 1; if (Math.abs(m) <= right) covR += 1; }
      return { n, v, exact, covN: covN / reps, covR: covR / reps };
    });
    const container = $('[data-chart="dep"]');
    const { svg, g, sx, sy, plot } = frame(container, { x0: 1, x1: 1000, y0: 2e-4, y1: 2, xLog: true, yLog: true, xLabel: 'n (log scale)', yLabel: 'Var(X̄ₙ) (log scale)' });
    const grid = checkpoints(1000, 20);
    line(g, grid.map((n) => [n, 1 / n]), sx, sy, COLORS[5], { 'stroke-dasharray': '5 4' });
    line(g, grid.map((n) => [n, L.ar1VarMean(rho, n)]), sx, sy, COLORS[0], { 'stroke-width': 2 });
    sims.forEach((s) => el('circle', { cx: sx(s.n), cy: sy(s.v), r: 4, class: 'chart-dot', fill: COLORS[1] }, g));
    hover(svg, plot, logInvert(plot, 1, 1000), (x) => {
      const n = Math.max(1, Math.round(x));
      const ex = L.ar1VarMean(rho, n);
      return `<strong>n = ${int(n)}</strong>Var(X̄ₙ) = ${fmt(ex, 3)}<br>independent: 1/n = ${fmt(1 / n, 3)}<br>effective sample size ${fmt(1 / ex, 3)}`;
    });
    legend(container, [['exact Var(X̄ₙ), AR(1)', COLORS[0], 'line'], ['simulated (3,000 sequences)', COLORS[1]], ['σ²/n, independent case', COLORS[5], 'line']]);
    const tau = (1 + rho) / (1 - rho);
    $('[data-dep-tiles]').innerHTML = tiles([
      ['Correlation ρ', fix(rho, 2), 'between consecutive observations'],
      ['Variance inflation (n → ∞)', fmt(tau, 3), '(1 + ρ)/(1 − ρ) = n·Var(X̄ₙ) in the limit'],
      ['Effective sample size, n = 1000', fmt(1 / L.ar1VarMean(rho, 1000), 4), 'independent observations worth the same'],
      ['Naive 95% interval, n = 1000', pct(sims[sims.length - 1].covN), 'real coverage of X̄ ± 1.96σ/√n']
    ]);
    $('[data-dep-table]').innerHTML = table(['n', 'Var(X̄ₙ) exact', 'simulated', 'σ²/n', 'effective n', 'coverage of naive ±1.96σ/√n', 'coverage with correct variance'],
      sims.map((s) => [int(s.n), fmt(s.exact, 3), fmt(s.v, 3), fmt(1 / s.n, 3), fmt(1 / s.exact, 3), pct(s.covN), pct(s.covR)]));
  };
  depForm.addEventListener('change', renderDep);

  // ================================================================ 5. Bayes: the alert
  const alertForm = $('[data-alert-form]');
  const renderAlert = () => {
    const prior = Number($('[name="prior"]', alertForm).value);
    const sens = Number($('[name="sens"]', alertForm).value);
    const fpr = Number($('[name="fpr"]', alertForm).value);
    const { evidence, posterior } = L.bayesAlert(prior, sens, fpr);
    const lr = sens / fpr;
    $('[data-alert-tiles]').innerHTML = tiles([
      ['Prior P(attack)', pct(prior, prior < 0.01 ? 2 : 1), `prior odds 1 : ${fmt((1 - prior) / prior, 4)}`],
      ['Likelihood ratio', fmt(lr, 4), 'P(alert | attack) / P(alert | benign)'],
      ['Evidence P(alert)', pct(evidence, 3), 'law of total probability'],
      ['Posterior P(attack | alert)', pct(posterior, 1), `posterior odds 1 : ${fmt((1 - posterior) / posterior, 3)}`]
    ]);
    const total = 100000;
    const att = total * prior;
    const ben = total - att;
    const tp = att * sens;
    const fp = ben * fpr;
    $('[data-alert-freq]').innerHTML = table(['Out of 100,000 events', 'alert', 'no alert', 'total'], [
      ['attack', int(tp), int(att - tp), int(att)],
      ['benign', int(fp), int(ben - fp), int(ben)],
      ['total', int(tp + fp), int(total - tp - fp), int(total)]
    ]) + `<p>Of the ${int(tp + fp)} alerts, only ${int(tp)} are real attacks: ${pct(posterior)}. The ${int(fp)} false alarms come from the huge benign population, so even a small false-positive rate produces more of them than there are attacks.</p>`;

    // Sequential: independent detectors, each with the same sensitivity and FPR, all alert.
    const steps = [prior];
    for (let k = 1; k <= 4; k += 1) steps.push(L.bayesAlert(steps[k - 1], sens, fpr).posterior);
    const container = $('[data-chart="alert"]');
    const W = container.clientWidth > 640 ? 900 : 560;
    container.innerHTML = '';
    const H = 230;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg' }, container);
    const axis = el('g', { class: 'chart-axis' }, svg);
    const plot = { x: 60, y: 14, w: W - 76, h: H - 58 };
    const bw = plot.w / steps.length;
    [0, 0.25, 0.5, 0.75, 1].forEach((t) => {
      const y = plot.y + plot.h - t * plot.h;
      el('line', { x1: plot.x, x2: plot.x + plot.w, y1: y, y2: y, class: 'chart-gridline' }, axis);
      el('text', { x: plot.x - 8, y: y + 4, 'text-anchor': 'end' }, axis).textContent = `${t * 100}%`;
    });
    steps.forEach((p, k) => {
      const x = plot.x + k * bw + bw * 0.2;
      const h = p * plot.h;
      const rect = el('rect', { x, y: plot.y + plot.h - h, width: bw * 0.6, height: Math.max(1, h), class: 'chart-bar', fill: k ? COLORS[0] : COLORS[5] }, svg);
      rect.addEventListener('pointermove', (event) => showTip(event, `<strong>${k ? `after ${k} independent alert${k > 1 ? 's' : ''}` : 'prior'}</strong>P(attack) = ${pct(p, 2)}`));
      rect.addEventListener('pointerleave', hideTip);
      el('text', { x: x + bw * 0.3, y: plot.y + plot.h - h - 6, 'text-anchor': 'middle', class: 'chart-annotation' }, svg).textContent = pct(p, p < 0.01 ? 2 : 1);
      el('text', { x: x + bw * 0.3, y: plot.y + plot.h + 16, 'text-anchor': 'middle' }, axis).textContent = k ? `${k} alert${k > 1 ? 's' : ''}` : 'prior';
    });
    el('text', { x: plot.x + plot.w / 2, y: H - 4, 'text-anchor': 'middle', class: 'chart-label' }, axis).textContent = 'yesterday’s posterior is today’s prior';
  };
  alertForm.addEventListener('change', renderAlert);

  // ================================================================ 6. Bayes: Beta-Binomial
  const PRIORS = {
    uniform: { a: 1, b: 1, label: 'Uniform Beta(1, 1)', note: 'no preference: every click rate equally plausible' },
    jeffreys: { a: 0.5, b: 0.5, label: 'Jeffreys Beta(½, ½)', note: 'reference prior, invariant to reparametrization' },
    informed: { a: 6, b: 34, label: 'Informed Beta(6, 34)', note: 'past campaigns: about 15%, worth 40 e-mails' },
    optimistic: { a: 2, b: 98, label: 'Over-optimistic Beta(2, 98)', note: '“our staff almost never clicks”: 2%, worth 100 e-mails' },
    dogmatic: { a: 20, b: 980, label: 'Dogmatic Beta(20, 980)', note: 'same 2% belief, but worth 1,000 e-mails' }
  };
  const bbForm = $('[data-bb-form]');
  const renderBB = () => {
    const pr = PRIORS[$('[name="prior"]', bbForm).value];
    let n = Math.max(0, Math.round(Number($('[name="n"]', bbForm).value) || 0));
    let k = Math.max(0, Math.round(Number($('[name="k"]', bbForm).value) || 0));
    if (k > n) { k = n; $('[name="k"]', bbForm).value = k; }
    const post = L.betaBinomial(pr.a, pr.b, k, n);
    const container = $('[data-chart="bb"]');
    const xs = [];
    for (let i = 0; i <= 500; i += 1) xs.push(0.0005 + (0.6 - 0.001) * (i / 500));
    const priorD = xs.map((x) => L.betaPdf(x, pr.a, pr.b));
    const postD = xs.map((x) => L.betaPdf(x, post.A, post.B));
    // Likelihood normalized to integrate to 1 (it is the Beta(k+1, n−k+1) density).
    const likD = n ? xs.map((x) => L.betaPdf(x, k + 1, n - k + 1)) : null;
    const yMax = Math.min(Math.max(...postD, ...(likD || [0]), ...priorD.filter(Number.isFinite)) * 1.08, 80);
    const { svg, g, sx, sy, plot } = frame(container, { x0: 0, x1: 0.6, y0: 0, y1: yMax, xLabel: 'click rate θ', yLabel: 'density' });
    const clip = (arr) => xs.map((x, i) => [x, Math.min(arr[i], yMax * 1.2)]);
    band(g, xs.filter((x) => x >= post.lo && x <= post.hi).map((x) => [x, 0]), xs.filter((x) => x >= post.lo && x <= post.hi).map((x) => [x, Math.min(yMax * 1.2, L.betaPdf(x, post.A, post.B))]), sx, sy, COLORS[0], 0.15);
    line(g, clip(priorD), sx, sy, COLORS[5], { 'stroke-width': 2, 'stroke-dasharray': '6 4' });
    if (likD) line(g, clip(likD), sx, sy, COLORS[2], { 'stroke-width': 2 });
    line(g, clip(postD), sx, sy, COLORS[0], { 'stroke-width': 2.5 });
    hover(svg, plot, linInvert(plot, 0, 0.6), (x) => `<strong>θ = ${fix(x, 3)}</strong>prior ${fmt(L.betaPdf(x, pr.a, pr.b), 3)}<br>likelihood (normalized) ${likD ? fmt(L.betaPdf(x, k + 1, n - k + 1), 3) : '—'}<br>posterior ${fmt(L.betaPdf(x, post.A, post.B), 3)}`);
    legend(container, [[`prior ${pr.label}`, COLORS[5], 'line'], [`likelihood: ${k} clicks out of ${n}`, COLORS[2], 'line'], [`posterior Beta(${fmt(post.A, 4)}, ${fmt(post.B, 4)})`, COLORS[0], 'line'], ['95% credible interval', COLORS[0], 'band']]);

    const priorMean = pr.a / (pr.a + pr.b);
    const wilson = n ? L.wilsonInterval(k, n) : [NaN, NaN];
    $('[data-bb-tiles]').innerHTML = tiles([
      ['Prior mean', pct(priorMean), pr.note],
      ['Maximum likelihood k/n', n ? pct(k / n) : '—', n ? `Wilson 95% CI ${pct(wilson[0])} – ${pct(wilson[1])}` : 'no data'],
      ['Posterior mean', pct(post.mean), `= ${fix(post.weight, 3)} · k/n + ${fix(1 - post.weight, 3)} · prior mean`],
      ['95% credible interval', `${pct(post.lo)} – ${pct(post.hi)}`, `posterior sd ${pct(post.sd, 2)}`],
      ['P(θ > 10% | data)', pct(1 - L.betaCdf(0.1, post.A, post.B)), 'the question the security team asks']
    ]);
    // Same data, every prior.
    $('[data-bb-table]').innerHTML = table(['Prior', 'prior mean', 'weight of the data n/(a+b+n)', 'posterior mean', '95% credible interval', 'P(θ > 10% | data)'],
      Object.values(PRIORS).map((p) => {
        const q = L.betaBinomial(p.a, p.b, k, n);
        return [p.label, pct(p.a / (p.a + p.b)), fix(q.weight, 3), pct(q.mean), `${pct(q.lo)} – ${pct(q.hi)}`, pct(1 - L.betaCdf(0.1, q.A, q.B))];
      }));
  };
  bbForm.addEventListener('input', renderBB);

  // Sequential learning with the true θ known.
  let seqSeed = 3;
  const renderSeq = () => {
    const theta = 0.15;
    const N = 2000;
    const seq = L.bernoulliSequence(theta, N, seqSeed);
    const cps = checkpoints(N, 16);
    const chosen = ['uniform', 'informed', 'optimistic', 'dogmatic'];
    const curves = chosen.map((key) => {
      const p = PRIORS[key];
      let k = 0;
      let idx = 0;
      const out = [];
      for (let n = 1; n <= N; n += 1) {
        k += seq[n - 1];
        if (n === cps[idx]) {
          const q = L.betaBinomial(p.a, p.b, k, n);
          out.push({ n, mean: q.mean, lo: q.lo, hi: q.hi, sd: q.sd });
          idx += 1;
        }
      }
      return { key, out };
    });
    const container = $('[data-chart="seq"]');
    const { svg, g, sx, sy, plot } = frame(container, { x0: 1, x1: N, y0: 0, y1: 0.6, xLog: true, xLabel: 'number of e-mails observed n (log scale)', yLabel: 'posterior of θ' });
    curves.forEach(({ out }, i) => {
      band(g, out.map((d) => [d.n, d.lo]), out.map((d) => [d.n, d.hi]), sx, sy, COLORS[i], 0.1);
      line(g, out.map((d) => [d.n, d.mean]), sx, sy, COLORS[i], { 'stroke-width': 2 });
    });
    el('line', { x1: plot.x, x2: plot.x + plot.w, y1: sy(theta), y2: sy(theta), class: 'chart-reference' }, g);
    el('text', { x: plot.x + 6, y: sy(theta) - 6, class: 'chart-reference-label' }, svg).textContent = `true θ = ${theta}`;
    hover(svg, plot, logInvert(plot, 1, N), (x) => {
      const j = cps.reduce((b, c, i) => (Math.abs(Math.log(c / x)) < Math.abs(Math.log(cps[b] / x)) ? i : b), 0);
      return `<strong>n = ${int(cps[j])}</strong>${curves.map(({ key, out }) => `${PRIORS[key].label}: ${pct(out[j].mean)} [${pct(out[j].lo)}, ${pct(out[j].hi)}]`).join('<br>')}`;
    });
    legend(container, curves.map(({ key }, i) => [PRIORS[key].label, COLORS[i], 'line']));
    const last = curves.map(({ key, out }) => [PRIORS[key].label, ...[10, 100, 1000, N].map((n) => { const d = out.find((o) => o.n >= n); return `${pct(d.mean)} ± ${pct(1.96 * d.sd)}`; }), fmt(Math.sqrt(N) * out[out.length - 1].sd, 3)]);
    $('[data-seq-table]').innerHTML = table(['Prior', 'n = 10', 'n = 100', 'n = 1,000', `n = ${int(N)}`, '√n · posterior sd at n = 2,000'], last) +
      `<p class="keygen-note">√θ(1−θ) = ${fix(Math.sqrt(theta * (1 - theta)), 3)}: the posterior standard deviation shrinks like √(θ(1−θ)/n), the same 1/√n as the frequentist standard error.</p>`;
  };
  $('[data-seq-rerun]').addEventListener('click', () => { seqSeed += 1; renderSeq(); });

  // ================================================================ wiring
  const renderAll = () => {
    renderLLN();
    renderTypewriter();
    renderSpike();
    renderCLT();
    renderScaling();
    renderKS();
    renderDep();
    renderAlert();
    renderBB();
    renderSeq();
  };
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    if (Math.abs(window.innerWidth - lastWidth) < 80) return;
    lastWidth = window.innerWidth;
    renderAll();
  });
  renderAll();
})();
