/* Lava Tuner — lava lamp background */

function hexToRgba(hex, a) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

class Lava {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.blobs = [];
    this.colors = ["#ff2e88", "#7b2ff7"];
    this.speed = 1;
    this.count = 8;
    this.t = Math.random() * 100;
    this.reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.resize();
  }
  resize() {
    // half-resolution canvas: the CSS blur hides it and it is much faster
    this.w = this.cv.width = Math.max(2, Math.floor(innerWidth * 0.5));
    this.h = this.cv.height = Math.max(2, Math.floor(innerHeight * 0.5));
    this.rebuild();
  }
  rebuild() {
    this.blobs = [];
    const base = Math.min(this.w, this.h);
    for (let i = 0; i < this.count; i++) {
      this.blobs.push({
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        r: (0.10 + Math.random() * 0.17) * base,
        rr: 0,
        phase: Math.random() * Math.PI * 2,
        spd: 0.5 + Math.random(),
        dx: (Math.random() - 0.5) * 0.4,
        ci: i % 2
      });
    }
  }
  update(dt) {
    const sp = this.speed * (this.reduced ? 0.3 : 1);
    this.t += dt * sp;
    for (const b of this.blobs) {
      b.y += Math.sin(this.t * 0.25 * b.spd + b.phase) * 0.5 * sp - 0.07 * sp;
      b.x += Math.sin(this.t * 0.18 * b.spd + b.phase * 2) * 0.35 * sp + b.dx * sp;
      b.rr = b.r * (1 + 0.14 * Math.sin(this.t * 0.4 + b.phase));
      if (b.y < -b.rr) b.y = this.h + b.rr;
      if (b.y > this.h + b.rr) b.y = -b.rr;
      if (b.x < -b.rr) b.x = this.w + b.rr;
      if (b.x > this.w + b.rr) b.x = -b.rr;
    }
  }
  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = "lighter";
    for (const b of this.blobs) {
      const col = this.colors[b.ci] || this.colors[0];
      const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, Math.max(1, b.rr));
      g.addColorStop(0, hexToRgba(col, 0.85));
      g.addColorStop(0.55, hexToRgba(col, 0.4));
      g.addColorStop(1, hexToRgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, Math.max(1, b.rr), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
  }
}
