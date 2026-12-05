/*
 * Poisson process simulated from its definition (a Bernoulli trial in each short time slot),
 * with the theoretical exponential and Erlang distributions and the Kolmogorov-Smirnov distance.
 * No dependencies; works in the browser and in Node.
 */
((root) => {
  // mulberry32: small seeded generator, so that every run is reproducible.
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

  // M paths, the first K arrival times of each. Time is cut into slots of length dt = p / lambda,
  // and an event occurs in each slot with probability p = lambda dt, independently of the others.
  // No exponential distribution is used: it has to come out of the simulation.
  // Returns a Float64Array with the K arrival times of path m in positions m*K ... m*K + K - 1.
  const simulate = (lambda, M = 2000, K = 20, p = 0.002, seed = 9) => {
    const random = rng(seed);
    const dt = p / lambda;
    const times = new Float64Array(M * K);
    for (let m = 0; m < M; m += 1) {
      let slot = 0;
      for (let k = 0; k < K; k += 1) {
        do slot += 1; while (random() >= p);
        times[m * K + k] = slot * dt;
      }
    }
    return { times, M, K, lambda, dt, p };
  };

  // T_k of every path (k = 1 ... K) and the interarrival X_k = T_k - T_{k-1}.
  const arrivals = ({ times, M, K }, k) => Float64Array.from({ length: M }, (_, m) => times[m * K + k - 1]);
  const interarrivals = ({ times, M, K }, k) => Float64Array.from({ length: M }, (_, m) => times[m * K + k - 1] - (k > 1 ? times[m * K + k - 2] : 0));

  // ---------------------------------------------------------------- theory
  const expPdf = (t, lambda) => (t < 0 ? 0 : lambda * Math.exp(-lambda * t));
  const expCdf = (t, lambda) => (t < 0 ? 0 : 1 - Math.exp(-lambda * t));
  const logFactorial = (n) => { let s = 0; for (let i = 2; i <= n; i += 1) s += Math.log(i); return s; };
  // Erlang(k, lambda) = Gamma(k, lambda) with integer k: the law of the k-th arrival time.
  const erlangPdf = (t, k, lambda) => (t <= 0 ? 0 : Math.exp(k * Math.log(lambda) + (k - 1) * Math.log(t) - lambda * t - logFactorial(k - 1)));
  const erlangCdf = (t, k, lambda) => {
    if (t <= 0) return 0;
    let term = Math.exp(-lambda * t); // P(N(t) = 0)
    let sum = term;
    for (let j = 1; j < k; j += 1) { term *= (lambda * t) / j; sum += term; } // P(N(t) = j)
    return 1 - sum; // P(T_k <= t) = P(N(t) >= k)
  };

  // ---------------------------------------------------------------- comparison
  const summary = (v) => {
    const n = v.length;
    const mean = v.reduce((s, x) => s + x, 0) / n;
    const variance = v.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1);
    return { n, mean, variance };
  };
  // Kolmogorov-Smirnov distance sup |F_n(t) - F(t)| between the empirical and a theoretical CDF.
  const ks = (values, cdf) => {
    const v = Float64Array.from(values).sort();
    const n = v.length;
    let d = 0;
    for (let i = 0; i < n; i += 1) {
      const F = cdf(v[i]);
      d = Math.max(d, (i + 1) / n - F, F - i / n);
    }
    return d;
  };
  const correlation = (a, b) => {
    const A = summary(a);
    const B = summary(b);
    let s = 0;
    for (let i = 0; i < a.length; i += 1) s += (a[i] - A.mean) * (b[i] - B.mean);
    return s / ((a.length - 1) * Math.sqrt(A.variance * B.variance));
  };

  root.PoissonLab = { rng, simulate, arrivals, interarrivals, expPdf, expCdf, erlangPdf, erlangCdf, summary, ks, correlation };
})(typeof window !== 'undefined' ? window : globalThis);
