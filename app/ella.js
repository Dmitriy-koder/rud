/* Lava Tuner — Ella, the living cube */

function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

class Ella {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext("2d");
    this.lookX = 0; this.lookY = 0;
    this.mood = "idle";           // idle | focus | perfect
    this.blink = 0; this.nextBlink = 2 + Math.random() * 3;
    this.particles = [];
    this.scale = 1; this.visible = true;
    this.t = Math.random() * 10;
    this.rms = 0; this.speakLevel = 0;
    this.colors = { a: "#ff2e88", b: "#7b2ff7", accent: "#00e5ff", good: "#3dff9e" };
    this.resize();
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.cv.clientWidth || 220, h = this.cv.clientHeight || 190;
    this.cv.width = w * dpr; this.cv.height = h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = w; this.h = h;
  }
  celebrate() {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, sp = 50 + Math.random() * 110;
      this.particles.push({
        x: this.w / 2, y: this.h / 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50,
        life: 1, size: 2.5 + Math.random() * 4,
        col: Math.random() < 0.5 ? this.colors.good : this.colors.accent
      });
    }
  }
  update(dt, target) {
    this.t += dt;
    const k = Math.min(1, dt * 8);
    this.lookX += (target.lookX - this.lookX) * k;
    this.lookY += (target.lookY - this.lookY) * k;
    this.rms += (target.rms - this.rms) * Math.min(1, dt * 10);
    this.nextBlink -= dt;
    if (this.nextBlink <= 0) { this.blink = 1; this.nextBlink = 2 + Math.random() * 4; }
    if (this.blink > 0) this.blink = Math.max(0, this.blink - dt * 8);
    this.speakLevel = target.speaking
      ? 0.5 + 0.5 * Math.sin(this.t * 16)
      : Math.max(0, this.speakLevel - dt * 6);
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 70 * dt; p.life -= dt * 1.1;
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }
  draw() {
    const ctx = this.ctx, w = this.w, h = this.h;
    ctx.clearRect(0, 0, w, h);
    if (!this.visible) return;

    const cx = w / 2, cy = h / 2 + 8 + Math.sin(this.t * 1.6) * 4;
    const s = Math.min(w, h) * 0.55 * this.scale;
    const stretch = 0.03 * Math.sin(this.t * 2.2) + Math.min(0.12, this.rms * 0.9);
    const lean = this.mood === "perfect" ? 0 : this.lookX * 0.09;

    // shadow
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#000";
    ctx.beginPath();
    ctx.ellipse(cx, h / 2 + s * 0.72, s * 0.42, s * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(lean);
    ctx.scale(1 + stretch, 1 - stretch);

    // body
    const grad = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
    grad.addColorStop(0, this.colors.a);
    grad.addColorStop(1, this.colors.b);
    ctx.save();
    ctx.shadowColor = this.mood === "perfect" ? this.colors.good : this.colors.accent;
    ctx.shadowBlur = this.mood === "perfect" ? 34 : 18;
    rr(ctx, -s / 2, -s / 2, s, s, s * 0.24);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // gloss
    const gloss = ctx.createRadialGradient(-s * 0.2, -s * 0.28, 0, -s * 0.2, -s * 0.28, s * 0.6);
    gloss.addColorStop(0, "rgba(255,255,255,0.30)");
    gloss.addColorStop(1, "rgba(255,255,255,0)");
    rr(ctx, -s / 2, -s / 2, s, s, s * 0.24);
    ctx.fillStyle = gloss;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.20)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const eyeDX = s * 0.21, eyeY = -s * 0.08, eyeR = s * 0.155;
    const dark = "#1b1030";

    if (this.mood === "perfect") {
      // happy closed eyes ∩ ∩
      ctx.strokeStyle = dark;
      ctx.lineWidth = s * 0.05;
      ctx.lineCap = "round";
      for (const ex of [-eyeDX, eyeDX]) {
        ctx.beginPath();
        ctx.arc(ex, eyeY + eyeR * 0.25, eyeR * 0.8, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      }
      // blush
      ctx.fillStyle = "rgba(255,120,170,0.4)";
      for (const ex of [-s * 0.3, s * 0.3]) {
        ctx.beginPath();
        ctx.arc(ex, s * 0.06, s * 0.07, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const open = Math.max(0.08, 1 - this.blink);
      for (const ex of [-eyeDX, eyeDX]) {
        ctx.save();
        ctx.translate(ex, eyeY);
        ctx.scale(1, open);
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(0, 0, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = dark;
        ctx.beginPath();
        ctx.arc(this.lookX * eyeR * 0.45, this.lookY * eyeR * 0.35, eyeR * 0.46, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.beginPath();
        ctx.arc(this.lookX * eyeR * 0.45 - eyeR * 0.15, this.lookY * eyeR * 0.35 - eyeR * 0.16, eyeR * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      // worried brows when far off
      if (this.mood === "focus" && Math.abs(this.lookX) > 0.35) {
        ctx.strokeStyle = dark;
        ctx.lineWidth = s * 0.035;
        ctx.lineCap = "round";
        const dir = Math.sign(this.lookX);
        for (const ex of [-eyeDX, eyeDX]) {
          ctx.beginPath();
          ctx.moveTo(ex - eyeR * 0.7, eyeY - eyeR * 1.35 + dir * (ex < 0 ? -1 : 1) * s * 0.02);
          ctx.lineTo(ex + eyeR * 0.7, eyeY - eyeR * 1.35 - dir * (ex < 0 ? -1 : 1) * s * 0.02);
          ctx.stroke();
        }
      }
    }

    // mouth
    const my = s * 0.2;
    ctx.fillStyle = dark;
    ctx.strokeStyle = dark;
    ctx.lineCap = "round";
    if (this.speakLevel > 0.05) {
      ctx.beginPath();
      ctx.ellipse(0, my, s * 0.09, s * 0.05 + s * 0.08 * this.speakLevel, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (this.mood === "perfect") {
      ctx.beginPath();
      ctx.arc(0, my - s * 0.02, s * 0.14, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.closePath();
      ctx.fill();
    } else if (this.mood === "focus") {
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      ctx.arc(0, my, s * 0.05, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.lineWidth = s * 0.04;
      ctx.beginPath();
      ctx.arc(0, my - s * 0.03, s * 0.1, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    }
    ctx.restore();

    // sparkles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.col;
      ctx.shadowColor = p.col;
      ctx.shadowBlur = 8;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.life * 3);
      const r = p.size;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.2, -r * 0.2, r, 0);
      ctx.quadraticCurveTo(r * 0.2, r * 0.2, 0, r);
      ctx.quadraticCurveTo(-r * 0.2, r * 0.2, -r, 0);
      ctx.quadraticCurveTo(-r * 0.2, -r * 0.2, 0, -r);
      ctx.fill();
      ctx.restore();
    }
  }
}
