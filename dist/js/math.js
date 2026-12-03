export const TAU = 2 * Math.PI;

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function fft(re, im, inverse = false) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const step = (inverse ? TAU : -TAU) / size;
    for (let j = 0; j < half; j++) {
      const c = Math.cos(step * j);
      const s = Math.sin(step * j);
      for (let a = j; a < n; a += size) {
        const b = a + half;
        const r = c * re[b] - s * im[b];
        const m = s * re[b] + c * im[b];
        re[b] = re[a] - r;
        im[b] = im[a] - m;
        re[a] += r;
        im[a] += m;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export function fft2(re, im, n, inverse = false) {
  const rr = new Float64Array(n);
  const ii = new Float64Array(n);
  for (let y = 0; y < n; y++) {
    fft(re.subarray(y * n, (y + 1) * n), im.subarray(y * n, (y + 1) * n), inverse);
  }
  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      rr[y] = re[y * n + x];
      ii[y] = im[y * n + x];
    }
    fft(rr, ii, inverse);
    for (let y = 0; y < n; y++) {
      re[y * n + x] = rr[y];
      im[y * n + x] = ii[y];
    }
  }
}

export function project(samples, f, rate) {
  let re = 0;
  let im = 0;
  for (let n = 0; n < samples.length; n++) {
    const a = (TAU * f * n) / rate;
    re += samples[n] * Math.cos(a);
    im -= samples[n] * Math.sin(a);
  }
  return [re, im];
}

export function hannWindow(n) {
  return Float64Array.from({ length: n }, (_, i) => (1 - Math.cos((TAU * i) / (n - 1))) / 2);
}

export function db(magnitude) {
  return Math.max(-80, 20 * Math.log10(Math.max(1e-6, magnitude)));
}
