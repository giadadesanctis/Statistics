/*
 * Covariance, correlation, the two least-squares regression lines, the check that r is the
 * signed geometric mean of their slopes, and the datasets and joint distributions used on the
 * page. No dependencies; works in the browser and in Node.
 */
((root) => {
  // ---------------------------------------------------------------- random numbers
  // mulberry32: small seeded generator, so that every dataset is reproducible.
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
  const normal = (random) => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random()); // Box-Muller
  const exponential = (random) => -Math.log(1 - random());

  // ---------------------------------------------------------------- moments and regression
  // One pass over the data: Welford's recurrences of Homework 4, extended to the co-deviation.
  const moments = (xs, ys) => {
    let n = 0;
    let mx = 0;
    let my = 0;
    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < xs.length; i += 1) {
      n += 1;
      const dx = xs[i] - mx; // deviations from the OLD means
      const dy = ys[i] - my;
      mx += dx / n;
      my += dy / n;
      sxx += dx * (xs[i] - mx); // old deviation times new deviation
      syy += dy * (ys[i] - my);
      sxy += dx * (ys[i] - my);
    }
    return { n, mx, my, sxx, syy, sxy };
  };

  // Both regression lines. y = a + b x minimizes the vertical squared errors,
  // x = a1 + b1 y the horizontal ones. r is NOT used here.
  const regression = (xs, ys) => {
    const m = moments(xs, ys);
    const b = m.sxy / m.sxx;
    const b1 = m.sxy / m.syy;
    return { ...m, b, a: m.my - b * m.mx, b1, a1: m.mx - b1 * m.my };
  };

  // Pearson's r from its definition: mean product of the standardized values (two passes).
  // The slopes are NOT used here, so comparing it with them is a real numerical check.
  const pearson = (xs, ys) => {
    const n = xs.length;
    const mean = (v) => v.reduce((s, t) => s + t, 0) / n;
    const sd = (v, m) => Math.sqrt(v.reduce((s, t) => s + (t - m) ** 2, 0) / n);
    const mx = mean(xs);
    const my = mean(ys);
    const sx = sd(xs, mx);
    const sy = sd(ys, my);
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += ((xs[i] - mx) / sx) * ((ys[i] - my) / sy);
    return sum / n;
  };

  // Geometric mean of the two slopes, with their common sign.
  const geometricMean = (b, b1) => Math.sign(b) * Math.sqrt(b * b1);

  // Sum of squared vertical errors of any line y = alpha + beta x.
  const sse = (xs, ys, alpha, beta) => {
    let s = 0;
    for (let i = 0; i < xs.length; i += 1) s += (ys[i] - alpha - beta * xs[i]) ** 2;
    return s;
  };

  // Everything the page needs about a dataset.
  const analyse = (xs, ys) => {
    const R = regression(xs, ys);
    const r = pearson(xs, ys);
    const g = geometricMean(R.b, R.b1);
    const residuals = xs.map((x, i) => ys[i] - R.a - R.b * x);
    return {
      ...R,
      sx: Math.sqrt(R.sxx / R.n),
      sy: Math.sqrt(R.syy / R.n),
      cov: R.sxy / R.n,
      r,
      g,
      gap: Math.abs(r - g),
      residualSum: residuals.reduce((s, e) => s + e, 0),
      residualDotX: residuals.reduce((s, e, i) => s + e * (xs[i] - R.mx), 0),
      sseY: sse(xs, ys, R.a, R.b),
      sseX: sse(ys, xs, R.a1, R.b1)
    };
  };

  // The identity on many random datasets of different size, shape, slope, sign and units.
  const stressTest = (count = 1000, seed = 1) => {
    const random = rng(seed);
    let maxGap = 0;
    let negative = 0;
    let maxProduct = 0;
    for (let k = 0; k < count; k += 1) {
      const n = 3 + Math.floor(random() * 198);
      const slope = 4 * random() - 2;
      const unitX = 10 ** (6 * random() - 3);
      const unitY = 10 ** (6 * random() - 3);
      const draw = random() < 0.5 ? normal : exponential;
      const xs = [];
      const ys = [];
      for (let i = 0; i < n; i += 1) {
        const x = draw(random);
        xs.push(unitX * x);
        ys.push(unitY * (slope * x + draw(random)));
      }
      const A = analyse(xs, ys);
      maxGap = Math.max(maxGap, A.gap);
      maxProduct = Math.max(maxProduct, A.b * A.b1);
      if (A.r < 0) negative += 1;
    }
    return { count, maxGap, negative, maxProduct };
  };

  // ---------------------------------------------------------------- CSV input
  // Two numeric columns separated by a comma, a semicolon, a tab or spaces, with an optional
  // header. With any separator other than the comma, the decimal comma is accepted too.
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
    if (xs.length < 3) throw new Error('At least three observations are needed: two points always lie on a line.');
    const constant = (v) => v.every((t) => t === v[0]);
    if (constant(xs) || constant(ys)) throw new Error('One of the variables is constant: its variance is zero, so r and one of the two lines are not defined.');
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
      id: 'firewall',
      title: 'Firewall load',
      xName: 'Connections per second',
      yName: 'CPU load (%)',
      model: 'Simulated: 200 one-minute intervals on a firewall. The CPU load is 12 + 0.35 x plus normal noise with standard deviation 8, with x the number of connections per second.',
      data: () => generate(8, 200, (u) => {
        const x = Math.max(10, round(120 + 35 * normal(u), 0));
        return [x, round(12 + 0.35 * x + 8 * normal(u), 1)];
      })
    },
    {
      id: 'training',
      title: 'Security training and phishing',
      xName: 'Training hours',
      yName: 'Click rate (%)',
      model: 'Simulated: 120 departments. The click rate in a phishing simulation is 28 − 1.6 x plus normal noise with standard deviation 6 (never below 0), with x the hours of training: a negative relationship.',
      data: () => generate(81, 120, (u) => {
        const x = round(12 * u(), 1);
        return [x, Math.max(0, round(28 - 1.6 * x + 6 * normal(u), 1))];
      })
    },
    {
      id: 'patching',
      title: 'Patch delay and risk',
      xName: 'Days since last patch',
      yName: 'Risk score',
      model: 'Simulated: 150 hosts. The risk score is 20 + 0.25 x plus normal noise with standard deviation 12 (never below 0), and the patch delay x is exponential with mean 30 days: a moderate relationship with a skewed x.',
      data: () => generate(82, 150, (u) => {
        const x = round(30 * exponential(u), 0);
        return [x, Math.max(0, round(20 + 0.25 * x + 12 * normal(u), 1))];
      })
    },
    {
      id: 'ports',
      title: 'Source port and payload (control)',
      xName: 'Ephemeral source port',
      yName: 'Payload (bytes)',
      model: 'Simulated: 300 flows. The source port is uniform on 49152–65535 and the payload is exponential with mean 600 bytes, drawn independently: the true correlation is exactly 0.',
      data: () => generate(83, 300, (u) => [49152 + Math.floor(16384 * u()), Math.round(600 * exponential(u))])
    },
    {
      id: 'hours',
      title: 'Hour of the day and failed logins',
      xName: 'Hour of the day',
      yName: 'Failed logins (%)',
      model: 'Simulated: 250 time slots. The failure rate is 5 + 0.2 (x − 12)² plus normal noise with standard deviation 3 (never below 0): a strong dependence, but symmetric around noon and therefore not linear.',
      data: () => generate(84, 250, (u) => {
        const x = round(24 * u(), 1);
        return [x, Math.max(0, round(5 + 0.2 * (x - 12) ** 2 + 3 * normal(u), 1))];
      })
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

  // ---------------------------------------------------------------- joint distributions
  const JOINTS = [
    { title: 'Independent', rule: 'X, Y ~ N(0, 1), independent', pair: (u) => [normal(u), normal(u)] },
    { title: 'Uncorrelated but dependent', rule: 'X ~ U(−1, 1), Y = X²', pair: (u) => { const x = 2 * u() - 1; return [x, x * x]; } }
  ];
  const sampleJoint = (J, n, seed) => generate(seed, n, J.pair);

  root.CorrelationLab = {
    rng,
    normal,
    exponential,
    moments,
    regression,
    pearson,
    geometricMean,
    sse,
    analyse,
    stressTest,
    parseCsv,
    sampleJoint,
    DATASETS,
    JOINTS
  };
})(typeof window !== 'undefined' ? window : globalThis);
