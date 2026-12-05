/*
 * Least-squares line and parabola, R² in both cases, the squared Pearson correlation and the
 * decomposition of the gap between them. No dependencies; works in the browser and in Node.
 */
((root) => {
  const rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const normal = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

  const mean = (v) => v.reduce((s, t) => s + t, 0) / v.length;
  const dot = (u, v) => u.reduce((s, t, i) => s + t * v[i], 0);

  // Solve the square system A z = r by Gaussian elimination with partial pivoting.
  const solve = (A, r) => {
    const n = r.length;
    const M = A.map((row, i) => [...row, r[i]]);
    for (let c = 0; c < n; c += 1) {
      let p = c;
      for (let i = c + 1; i < n; i += 1) if (Math.abs(M[i][c]) > Math.abs(M[p][c])) p = i;
      [M[c], M[p]] = [M[p], M[c]];
      if (Math.abs(M[c][c]) < 1e-12) throw new Error('The normal equations are singular: at least three distinct x values are needed for a parabola.');
      for (let i = c + 1; i < n; i += 1) {
        const f = M[i][c] / M[c][c];
        for (let j = c; j <= n; j += 1) M[i][j] -= f * M[c][j];
      }
    }
    const z = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i -= 1) {
      let s = M[i][n];
      for (let j = i + 1; j < n; j += 1) s -= M[i][j] * z[j];
      z[i] = s / M[i][i];
    }
    return z;
  };

  // Least-squares polynomial of degree 1 or 2. The normal equations sum_i u_i^(j+k) z_k = sum_i u_i^j y_i
  // are solved in the standardized variable u = (x - m) / s, which keeps them well conditioned,
  // and the coefficients are then written back in powers of x.
  const polyFit = (xs, ys, degree) => {
    const m = mean(xs);
    const s = Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
    const us = xs.map((x) => (x - m) / s);
    const power = (j) => us.map((u) => u ** j);
    const A = [];
    const r = [];
    for (let j = 0; j <= degree; j += 1) {
      A.push([...Array(degree + 1)].map((_, k) => power(j + k).reduce((t, v) => t + v, 0)));
      r.push(dot(power(j), ys));
    }
    const [al, be, ga = 0] = solve(A, r);
    const c = ga / (s * s);
    const b = be / s - (2 * ga * m) / (s * s);
    const a = al - (be * m) / s + (ga * m * m) / (s * s);
    const fitted = us.map((u) => al + be * u + ga * u * u);
    const residuals = ys.map((y, i) => y - fitted[i]);
    return { a, b, c, fitted, residuals, sse: dot(residuals, residuals) };
  };

  const pearson = (xs, ys) => {
    const mx = mean(xs);
    const my = mean(ys);
    const dx = xs.map((x) => x - mx);
    const dy = ys.map((y) => y - my);
    return dot(dx, dy) / Math.sqrt(dot(dx, dx) * dot(dy, dy));
  };

  const analyse = (xs, ys) => {
    const n = xs.length;
    const my = mean(ys);
    const sst = ys.reduce((s, y) => s + (y - my) ** 2, 0);
    const line = polyFit(xs, ys, 1);
    const parabola = polyFit(xs, ys, 2);
    const r = pearson(xs, ys);
    const R2lin = 1 - line.sse / sst;
    const R2quad = 1 - parabola.sse / sst;
    // u-tilde: the part of x² that is not a linear function of x (residual of x² on 1, x).
    const sq = xs.map((x) => x * x);
    const ut = polyFit(xs, sq, 1).residuals;
    return {
      n,
      sst,
      r,
      line,
      parabola,
      R2lin,
      R2quad,
      ryyhat2: pearson(ys, parabola.fitted) ** 2, // squared correlation between y and the fitted values
      adjusted: 1 - ((1 - R2quad) * (n - 1)) / (n - 3), // two regressors: x and x²
      gap: R2quad - r * r,
      gapFormula: (parabola.c ** 2 * dot(ut, ut)) / sst, // c² ||u-tilde||² / SST
      covResidualSquare: dot(ut, line.residuals) / n // zero exactly when c = 0
    };
  };

  // ---------------------------------------------------------------- CSV input (as in Homework 8)
  const parseCsv = (text) => {
    const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
    if (!lines.length) throw new Error('The data are empty.');
    const sep = [';', '\t', ','].find((s) => lines[0].includes(s)) ?? /\s+/;
    const number = (v) => {
      const s = sep === ',' ? v : v.replace(',', '.');
      return s === '' ? NaN : Number(s);
    };
    const rows = lines.map((l) => l.split(sep).map((v) => v.trim().replace(/^"(.*)"$/, '$1')));
    let names = ['X', 'Y'];
    let first = 1;
    if (rows[0].length >= 2 && rows[0].slice(0, 2).every((v) => Number.isNaN(number(v)))) {
      names = rows.shift().slice(0, 2).map((v, i) => v || names[i]);
      first = 2;
    }
    const xs = [];
    const ys = [];
    rows.forEach((row, k) => {
      const x = number(row[0]);
      const y = number(row[1] ?? '');
      if (row.length !== 2 || !Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`Line ${k + first} does not contain exactly two numbers.`);
      xs.push(x);
      ys.push(y);
    });
    if (new Set(xs).size < 3) throw new Error('At least three distinct x values are needed: through two points there are infinitely many parabolas.');
    if (ys.every((y) => y === ys[0])) throw new Error('y is constant: its variance is zero, so R² is not defined.');
    return { names, xs, ys };
  };

  // ---------------------------------------------------------------- datasets
  const generate = (seed, n, pair) => {
    const random = rng(seed);
    const xs = [];
    const ys = [];
    for (let i = 0; i < n; i += 1) {
      const [x, y] = pair(random);
      xs.push(x);
      ys.push(y);
    }
    return { xs, ys };
  };
  const round = (v, d) => Number(v.toFixed(d));

  const DATASETS = [
    {
      id: 'hours',
      title: 'Hour of the day and failed logins',
      xName: 'Hour of the day',
      yName: 'Failed logins (%)',
      model: 'The U-shaped dataset of Homework 8 (250 simulated time slots): the failure rate is 5 + 0.2 (x − 12)² plus normal noise with standard deviation 3. The line found almost nothing there.',
      data: () => generate(84, 250, (u) => {
        const x = round(24 * u(), 1);
        return [x, Math.max(0, round(5 + 0.2 * (x - 12) ** 2 + 3 * normal(u), 1))];
      })
    },
    {
      id: 'latency',
      title: 'Server load and response time',
      xName: 'Requests per second',
      yName: 'Response time (ms)',
      model: 'Simulated: 150 measurements. The response time is 20 + 0.01 x + 0.00008 x² plus normal noise with standard deviation 6: it grows faster as the server saturates.',
      data: () => generate(91, 150, (u) => {
        const x = Math.round(1000 * u());
        return [x, round(20 + 0.01 * x + 0.00008 * x * x + 6 * normal(u), 1)];
      })
    },
    {
      id: 'firewall',
      title: 'Firewall load (linear)',
      xName: 'Connections per second',
      yName: 'CPU load (%)',
      model: 'The firewall dataset of Homework 8 (200 simulated intervals): the CPU load is 12 + 0.35 x plus normal noise with standard deviation 8. The true relationship is a line.',
      data: () => generate(8, 200, (u) => {
        const x = Math.max(10, round(120 + 35 * normal(u), 0));
        return [x, round(12 + 0.35 * x + 8 * normal(u), 1)];
      })
    },
    {
      id: 'cubic',
      title: 'Symmetric S-curve',
      xName: 'x',
      yName: 'y = x³',
      model: 'Constructed: x = −2, −1.8, …, 2 and y = x³, without noise. The x values are symmetric around their mean and y is an odd function of x − x̄, so the parabola cannot improve on the line.',
      data: () => {
        const xs = [...Array(21)].map((_, i) => round(-2 + 0.2 * i, 1));
        return { xs, ys: xs.map((x) => round(x ** 3, 3)) };
      }
    },
    {
      id: 'hand',
      title: 'Worked example',
      xName: 'Exposed services',
      yName: 'Vulnerabilities found',
      model: 'The five hosts of the example computed by hand above.',
      data: () => ({ xs: [1, 2, 3, 4, 5], ys: [2, 4, 5, 4, 5] })
    }
  ];

  root.ParabolaLab = { solve, polyFit, pearson, analyse, parseCsv, DATASETS };
})(typeof window !== 'undefined' ? window : globalThis);
