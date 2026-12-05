/* Lava Tuner — pitch detection (normalized autocorrelation, McLeod-style peak pick) */

function autoCorrelate(buf, sampleRate, gate = 0.008, clarityMin = 0.35) {
  let SIZE = buf.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < gate) return { freq: -1, rms, clarity: 0 };

  // trim silence at the edges
  let r1 = 0, r2 = SIZE - 1;
  const thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) if (Math.abs(buf[i]) < thres) { r1 = i; break; }
  for (let i = 1; i < SIZE / 2; i++) if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }
  const b = buf.slice(r1, r2);
  SIZE = b.length;

  const maxLag = Math.min(SIZE - 2, Math.floor(sampleRate / 25)); // down to 25 Hz
  if (maxLag < 16) return { freq: -1, rms, clarity: 0 };

  // Normalized correlation over a fixed analysis window.
  // Dividing by sqrt(e0 * eLag) removes both the triangular-envelope bias
  // and the shifted-window energy modulation (critical for bass notes).
  const W = SIZE - maxLag;
  let e0 = 0;
  for (let j = 0; j < W; j++) e0 += b[j] * b[j];
  if (e0 < 1e-12) return { freq: -1, rms, clarity: 0 };
  const c = new Float64Array(maxLag + 1);
  let el = e0;
  for (let lag = 0; lag <= maxLag; lag++) {
    let sum = 0;
    for (let j = 0; j < W; j++) sum += b[j] * b[j + lag];
    c[lag] = sum / Math.sqrt(e0 * el);
    if (lag < maxLag) {
      const out = b[lag], inn = b[lag + W];
      el += inn * inn - out * out;
      if (el < 1e-12) el = 1e-12;
    }
  }

  // smooth so noise ripples cannot fake peaks
  const cs = new Float64Array(maxLag + 1);
  cs[0] = c[0]; cs[maxLag] = c[maxLag];
  for (let i = 1; i < maxLag; i++) cs[i] = (c[i - 1] + 2 * c[i] + c[i + 1]) / 4;

  const minLag = Math.max(2, Math.floor(sampleRate / 1600)); // up to 1600 Hz
  // skip the initial descent from zero lag (with hysteresis)
  const eps = 0.001;
  let d = minLag;
  while (d < maxLag && cs[d] >= cs[d + 1] - eps) d++;
  let maxval = -1, maxpos = -1;
  for (let i = d; i <= maxLag; i++) if (cs[i] > maxval) { maxval = cs[i]; maxpos = i; }
  if (maxpos <= 0) return { freq: -1, rms, clarity: 0 };

  // prefer the first strong peak (avoids octave-down errors)
  let chosen = maxpos;
  for (let i = Math.max(d, 1); i < maxLag; i++) {
    if (cs[i] > cs[i - 1] && cs[i] >= cs[i + 1] && cs[i] >= 0.9 * maxval) { chosen = i; break; }
  }

  const clarity = c[chosen];
  if (clarity < clarityMin) return { freq: -1, rms, clarity };

  // parabolic interpolation for sub-sample accuracy
  let T0 = chosen;
  const x1 = c[T0 - 1] || 0, x2 = c[T0], x3 = c[T0 + 1] || 0;
  const a = (x1 + x3 - 2 * x2) / 2, bb = (x3 - x1) / 2;
  if (a) T0 = T0 - bb / (2 * a);
  const freq = sampleRate / T0;
  if (freq < 25 || freq > 1600) return { freq: -1, rms, clarity };
  return { freq, rms, clarity };
}

class PitchEngine {
  constructor() {
    this.ctx = null; this.analyser = null; this.buf = null;
    this.stream = null; this.history = [];
  }
  async start() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC();
    await this.ctx.resume();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 4096;
    src.connect(this.analyser);
    this.buf = new Float32Array(this.analyser.fftSize);
  }
  read(gate, clarityMin) {
    if (!this.analyser) return { freq: -1, rms: 0, clarity: 0 };
    this.analyser.getFloatTimeDomainData(this.buf);
    const res = autoCorrelate(this.buf, this.ctx.sampleRate, gate, clarityMin);
    if (res.freq > 0) {
      this.history.push(res.freq);
      if (this.history.length > 3) this.history.shift();
      const sorted = [...this.history].sort((a, b) => a - b);
      res.freq = sorted[Math.floor(sorted.length / 2)]; // median kills octave glitches
    } else {
      this.history.length = 0;
    }
    return res;
  }
  stop() {
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    if (this.ctx) this.ctx.close().catch(() => {});
    this.ctx = null; this.analyser = null; this.stream = null;
  }
}

if (typeof module !== "undefined" && module.exports) module.exports = { autoCorrelate, PitchEngine };
