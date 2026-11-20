/*
 * Simulations and special functions for Homework 7: modes of convergence (sample paths of
 * the running mean, counterexamples, CLT scaling, dependent sequences) and Bayesian updating
 * (base-rate problem, Beta-Binomial model). No dependencies; works in the browser and in Node.
 */
((root) => {
  // ---------------------------------------------------------------- random numbers
  // mulberry32: small seeded generator, so that every figure is reproducible.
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

  // Standard normal by Box-Muller.
  const gauss = (random) => {
    let u = random();
    while (u <= 0) u = random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };

  // ---------------------------------------------------------------- the distributions of X_i
  // Each one has mean mu and standard deviation sigma, used to centre and scale.
  // The names refer to the security quantity the variable models on the page.
  const DISTRIBUTIONS = {
    bernoulli: {
      label: 'Bernoulli(0.1): a login attempt succeeds',
      mu: 0.1,
      sigma: Math.sqrt(0.1 * 0.9),
      draw: (random) => (random() < 0.1 ? 1 : 0)
    },
    exponential: {
      label: 'Exponential(1): time between two alerts',
      mu: 1,
      sigma: 1,
      draw: (random) => -Math.log(1 - random())
    },
    uniform: {
      label: 'Uniform(0, 1): normalized packet size',
      mu: 0.5,
      sigma: Math.sqrt(1 / 12),
      draw: (random) => random()
    },
    pareto: {
      label: 'Pareto(α = 3): size of an exfiltrated file',
      // x_m = 1, alpha = 3: mean 1.5, variance 0.75, infinite third moment (heavy right skew).
      mu: 1.5,
      sigma: Math.sqrt(0.75),
      draw: (random) => (1 - random()) ** (-1 / 3)
    }
  };

  // ---------------------------------------------------------------- sample paths of the running mean
  // m paths of the running mean X̄_1, ..., X̄_N. Returned as Float64Array rows.
  const runningMeans = (dist, m, N, seed) => {
    const random = rng(seed);
    const paths = [];
    for (let p = 0; p < m; p += 1) {
      const row = new Float64Array(N);
      let s = 0;
      for (let n = 1; n <= N; n += 1) {
        s += dist.draw(random);
        row[n - 1] = s / n;
      }
      paths.push(row);
    }
    return paths;
  };

  // Three diagnostics of the paths at each checkpoint n:
  //  - inProb: fraction of paths with |X̄_n − μ| > ε             → estimates P(|X̄_n − μ| > ε)
  //  - asTail: fraction with |X̄_m − μ| > ε for some m ≥ n (≤ N) → estimates P(sup_{m≥n} |X̄_m − μ| > ε)
  //  - mse:    mean of (X̄_n − μ)²                               → estimates E(X̄_n − μ)² = σ²/n
  const pathDiagnostics = (paths, mu, eps, checkpoints) => {
    const N = paths[0].length;
    const m = paths.length;
    // lastExit[p]: last index (1-based) where path p is outside the band, 0 if never.
    const lastExit = paths.map((row) => {
      for (let n = N; n >= 1; n -= 1) if (Math.abs(row[n - 1] - mu) > eps) return n;
      return 0;
    });
    return checkpoints.map((n) => {
      let out = 0;
      let tail = 0;
      let sq = 0;
      for (let p = 0; p < m; p += 1) {
        const d = paths[p][n - 1] - mu;
        if (Math.abs(d) > eps) out += 1;
        if (lastExit[p] >= n) tail += 1;
        sq += d * d;
      }
      return { n, inProb: out / m, asTail: tail / m, mse: sq / m };
    });
  };

  // ---------------------------------------------------------------- counterexamples
  // Typewriter (sliding blocks) sequence on U ~ Uniform(0,1): at step n, with n = 2^k + j,
  // X_n = 1 if U ∈ [j/2^k, (j+1)/2^k), else 0. P(X_n = 1) = 2^-k → 0 (in probability and in L²),
  // but every U is covered once per generation k, so X_n(U) = 1 infinitely often: no a.s. limit.
  const typewriter = (u, N) => {
    const out = new Uint8Array(N);
    for (let n = 1; n <= N; n += 1) {
      const k = Math.floor(Math.log2(n));
      const j = n - 2 ** k;
      const width = 2 ** -k;
      out[n - 1] = u >= j * width && u < (j + 1) * width ? 1 : 0;
    }
    return out;
  };

  // Escaping spike: Y_n = n · 1{U < 1/n}. For each U > 0, Y_n(U) = 0 as soon as n > 1/U,
  // so Y_n → 0 a.s. (and in probability), but E Y_n² = n → ∞ and even E Y_n = 1: no L² (or L¹) limit.
  const spike = (u, n) => (u < 1 / n ? n : 0);

  // ---------------------------------------------------------------- CLT
  // Standard normal CDF via erfc (Numerical Recipes rational approximation, |error| < 1.2e-7).
  const erfc = (x) => {
    const z = Math.abs(x);
    const t = 1 / (1 + 0.5 * z);
    const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
      t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
      t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  };
  const normalCdf = (x) => 0.5 * erfc(-x / Math.SQRT2);
  const normalPdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

  // reps independent values of the centred sum scaled by n^alpha: (S_n − nμ) / (σ n^alpha).
  // alpha = 1/2 is the CLT standardization Z_n; alpha = 1 gives (X̄_n − μ)/σ.
  const scaledSums = (dist, n, reps, alpha, seed) => {
    const random = rng(seed);
    const out = new Float64Array(reps);
    const scale = dist.sigma * n ** alpha;
    for (let r = 0; r < reps; r += 1) {
      let s = 0;
      for (let i = 0; i < n; i += 1) s += dist.draw(random);
      out[r] = (s - n * dist.mu) / scale;
    }
    return out;
  };

  // Kolmogorov-Smirnov distance between the empirical CDF of the values and Φ.
  const ksToNormal = (values) => {
    const v = Float64Array.from(values).sort();
    const m = v.length;
    let d = 0;
    for (let i = 0; i < m; i += 1) {
      const F = normalCdf(v[i]);
      d = Math.max(d, Math.abs((i + 1) / m - F), Math.abs(F - i / m));
    }
    return d;
  };

  const meanVar = (values) => {
    let mean = 0;
    let m2 = 0;
    let k = 0;
    for (const x of values) { // Welford, as in Homework 4
      k += 1;
      const d = x - mean;
      mean += d / k;
      m2 += d * (x - mean);
    }
    return { mean, variance: k > 1 ? m2 / (k - 1) : 0 };
  };

  // ---------------------------------------------------------------- dependent sequences
  // Stationary AR(1) with N(0,1) marginals: X_1 ~ N(0,1), X_i = ρ X_{i-1} + √(1−ρ²) ε_i.
  // Corr(X_i, X_{i+h}) = ρ^h. reps independent sequences of length n, returns their sample means.
  const ar1Means = (rho, n, reps, seed) => {
    const random = rng(seed);
    const c = Math.sqrt(1 - rho * rho);
    const out = new Float64Array(reps);
    for (let r = 0; r < reps; r += 1) {
      let x = gauss(random);
      let s = x;
      for (let i = 1; i < n; i += 1) {
        x = rho * x + c * gauss(random);
        s += x;
      }
      out[r] = s / n;
    }
    return out;
  };

  // Exact Var(X̄_n) for the AR(1) above: (1/n²) Σ_i Σ_j ρ^|i−j|
  //   = (1/n) [1 + 2 Σ_{h=1}^{n−1} (1 − h/n) ρ^h].
  const ar1VarMean = (rho, n) => {
    let s = 1;
    let p = 1;
    for (let h = 1; h < n; h += 1) {
      p *= rho;
      s += 2 * (1 - h / n) * p;
    }
    return s / n;
  };

  // ---------------------------------------------------------------- Bayes, discrete
  // Detector with sensitivity P(alert | attack) and false-positive rate P(alert | benign).
  const bayesAlert = (prior, sensitivity, fpr) => {
    const evidence = sensitivity * prior + fpr * (1 - prior);
    return { evidence, posterior: (sensitivity * prior) / evidence };
  };

  // ---------------------------------------------------------------- Bayes, Beta-Binomial
  // log Γ by Lanczos (g = 7, n = 9), relative error ~1e-15.
  const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  const logGamma = (x) => {
    if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - logGamma(1 - x);
    const z = x - 1;
    let a = LANCZOS[0];
    const t = z + 7.5;
    for (let i = 1; i < 9; i += 1) a += LANCZOS[i] / (z + i);
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
  };
  const logBeta = (a, b) => logGamma(a) + logGamma(b) - logGamma(a + b);

  // Density on (0, 1); the end points are nudged inwards so that a < 1 or b < 1 stay finite.
  const betaPdf = (x, a, b) => {
    const t = Math.min(1 - 1e-9, Math.max(1e-9, x));
    return Math.exp((a - 1) * Math.log(t) + (b - 1) * Math.log1p(-t) - logBeta(a, b));
  };

  // Regularized incomplete beta I_x(a, b) by the Lentz continued fraction (Numerical Recipes).
  const betacf = (x, a, b) => {
    const FPMIN = 1e-300;
    let c = 1;
    let d = 1 - ((a + b) * x) / (a + 1);
    if (Math.abs(d) < FPMIN) d = FPMIN;
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 300; m += 1) {
      const m2 = 2 * m;
      let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1) < 1e-15) break;
    }
    return h;
  };
  const betaCdf = (x, a, b) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const front = Math.exp(a * Math.log(x) + b * Math.log1p(-x) - logBeta(a, b));
    return x < (a + 1) / (a + b + 2) ? (front * betacf(x, a, b)) / a : 1 - (front * betacf(1 - x, b, a)) / b;
  };
  // Quantile by bisection (monotone, 60 halvings give full double precision on [0, 1]).
  const betaQuantile = (q, a, b) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 60; i += 1) {
      const mid = (lo + hi) / 2;
      if (betaCdf(mid, a, b) < q) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  };

  // Posterior summaries for prior Beta(a, b) and k successes in n trials.
  const betaBinomial = (a, b, k, n) => {
    const A = a + k;
    const B = b + n - k;
    const mean = A / (A + B);
    const sd = Math.sqrt((A * B) / ((A + B) ** 2 * (A + B + 1)));
    const weight = n / (a + b + n); // posterior mean = weight · k/n + (1 − weight) · prior mean
    return {
      A, B, mean, sd, weight,
      mode: A > 1 && B > 1 ? (A - 1) / (A + B - 2) : null,
      lo: betaQuantile(0.025, A, B),
      hi: betaQuantile(0.975, A, B)
    };
  };

  // Wald and Wilson 95% intervals for a proportion, to compare with the credible interval.
  const waldInterval = (k, n) => {
    const p = k / n;
    const h = 1.959964 * Math.sqrt((p * (1 - p)) / n);
    return [Math.max(0, p - h), Math.min(1, p + h)];
  };
  const wilsonInterval = (k, n) => {
    const z = 1.959964;
    const p = k / n;
    const den = 1 + (z * z) / n;
    const centre = (p + (z * z) / (2 * n)) / den;
    const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
    return [Math.max(0, centre - h), Math.min(1, centre + h)];
  };

  // Bernoulli(p) sequence, for sequential updating.
  const bernoulliSequence = (p, N, seed) => {
    const random = rng(seed);
    const out = new Uint8Array(N);
    for (let i = 0; i < N; i += 1) out[i] = random() < p ? 1 : 0;
    return out;
  };

  const api = {
    rng, gauss, DISTRIBUTIONS, runningMeans, pathDiagnostics, typewriter, spike,
    normalCdf, normalPdf, scaledSums, ksToNormal, meanVar, ar1Means, ar1VarMean,
    bayesAlert, logGamma, betaPdf, betaCdf, betaQuantile, betaBinomial, waldInterval, wilsonInterval,
    bernoulliSequence
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ConvergenceLab = api;
})(typeof window !== 'undefined' ? window : globalThis);
