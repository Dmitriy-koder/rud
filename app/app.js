/* Lava Tuner — main app logic */
"use strict";

const SHARP = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const NOTE_IDX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const GOOD = "#3dff9e";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function noteToMidi(n) {
  const m = /^([A-Ga-g])([#b]?)(-?\d{1,2})$/.exec(n.trim());
  if (!m) return null;
  let semi = NOTE_IDX[m[1].toUpperCase()];
  if (m[2] === "#") semi++;
  if (m[2] === "b") semi--;
  return (parseInt(m[3], 10) + 1) * 12 + semi;
}
const midiToFreq = (m, a4) => a4 * Math.pow(2, (m - 69) / 12);

const PRESETS = [
  { id: "guitar-std", ru: "Гитара · стандарт E", en: "Guitar · standard E", notes: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "drop-d", ru: "Гитара · Drop D", en: "Guitar · Drop D", notes: ["D2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "half-down", ru: "Гитара · на полтона ниже", en: "Guitar · half step down", notes: ["Eb2", "Ab2", "Db3", "Gb3", "Bb3", "Eb4"] },
  { id: "drop-c", ru: "Гитара · Drop C", en: "Guitar · Drop C", notes: ["C2", "G2", "C3", "F3", "A3", "D4"] },
  { id: "open-g", ru: "Гитара · Open G", en: "Guitar · Open G", notes: ["D2", "G2", "D3", "G3", "B3", "D4"] },
  { id: "open-d", ru: "Гитара · Open D", en: "Guitar · Open D", notes: ["D2", "A2", "D3", "F#3", "A3", "D4"] },
  { id: "dadgad", ru: "Гитара · DADGAD", en: "Guitar · DADGAD", notes: ["D2", "A2", "D3", "G3", "A3", "D4"] },
  { id: "seven", ru: "7-струнная · B", en: "7-string · B", notes: ["B1", "E2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "eight", ru: "8-струнная · F#", en: "8-string · F#", notes: ["F#1", "B1", "E2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "twelve", ru: "12-струнная · E", en: "12-string · E", notes: ["E2", "A2", "D3", "G3", "B3", "E4"] },
  { id: "baritone", ru: "Баритон · B", en: "Baritone · B", notes: ["B1", "E2", "A2", "D3", "F#3", "B2"] },
  { id: "bass4", ru: "Бас · 4 струны", en: "Bass · 4-string", notes: ["E1", "A1", "D2", "G2"] },
  { id: "bass5", ru: "Бас · 5 струн", en: "Bass · 5-string", notes: ["B0", "E1", "A1", "D2", "G2"] },
  { id: "bass6", ru: "Бас · 6 струн", en: "Bass · 6-string", notes: ["B0", "E1", "A1", "D2", "G2", "C3"] },
  { id: "uke", ru: "Укулеле · GCEA", en: "Ukulele · GCEA", notes: ["G4", "C4", "E4", "A4"] }
];

const PALETTES = {
  magma: { bg1: "#1a0b2e", bg2: "#0d0518", blobA: "#ff2e88", blobB: "#7b2ff7", accent: "#00e5ff" },
  ocean: { bg1: "#04182e", bg2: "#020a16", blobA: "#00c2ff", blobB: "#0051ff", accent: "#7df9ff" },
  toxic: { bg1: "#0c1f0c", bg2: "#040d04", blobA: "#a8ff00", blobB: "#00ff88", accent: "#eaff00" },
  sunset: { bg1: "#2e0d16", bg2: "#140409", blobA: "#ff7a00", blobB: "#ff2e63", accent: "#ffd166" },
  candy: { bg1: "#26063f", bg2: "#0e021a", blobA: "#ff6ec7", blobB: "#8a2be2", accent: "#6ef3ff" }
};

const STORE_KEY = "lavaTuner.settings.v1";
const DEFAULTS = {
  lang: "ru", a4: 440, tolerance: 5, sensitivity: 60, smoothing: 50,
  voiceOn: true, voiceRate: 1.05, voicePitch: 1.15, talk: "normal",
  chime: true, haptics: true,
  palette: "magma", colors: { ...PALETTES.magma },
  blobSpeed: 1, blobCount: 8, cubeOn: true, cubeScale: 1, demo: false,
  tuningId: "guitar-std", customTunings: []
};

let settings = loadSettings();
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
    return { ...DEFAULTS, ...s, colors: { ...DEFAULTS.colors, ...(s.colors || {}) }, customTunings: s.customTunings || [] };
  } catch (e) { return { ...DEFAULTS, colors: { ...DEFAULTS.colors } }; }
}
function saveSettings() { try { localStorage.setItem(STORE_KEY, JSON.stringify(settings)); } catch (e) {} }
const t = (key) => (I18N[settings.lang] && I18N[settings.lang][key]) || I18N.en[key] || key;

/* ---------- state ---------- */
const engine = new PitchEngine();
const lava = new Lava(document.getElementById("lava"));
const ella = new Ella(document.getElementById("ella"));
let running = false, mode = -1, currentAuto = -1, strings = [];
let needleCents = 0, demoT = 0;
let lastDir = null, lastSpokenAt = 0, lastSignalAt = 0;
let ellaSpeaking = false, bubbleActiveUntil = 0, bubbleTimer = null;
let accentColor = settings.colors.accent;
const state = { signal: null, dir: null };

/* ---------- dom ---------- */
const $ = (id) => document.getElementById(id);
const noteBig = $("noteBig"), targetLabel = $("targetLabel"), freqLabel = $("freqLabel"), centsLabel = $("centsLabel");
const hintPill = $("hintPill"), stringsRow = $("stringsRow"), tuningSelect = $("tuningSelect");
const bubble = $("bubble"), statusText = $("statusText"), statusDot = $("statusDot");
const startOverlay = $("startOverlay"), sheet = $("sheet"), sheetBackdrop = $("sheetBackdrop"), toastEl = $("toast");
const gaugeCv = $("gauge"), gaugeCtx = gaugeCv.getContext("2d");
let gaugeW = 0, gaugeH = 0, chipEls = [], autoChip = null;

/* ---------- speech ---------- */
if ("speechSynthesis" in window) {
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices();
}
function pickVoice(lang) {
  if (!("speechSynthesis" in window)) return null;
  const vs = speechSynthesis.getVoices();
  const want = lang === "ru" ? "ru" : "en";
  const cands = vs.filter(v => v.lang.toLowerCase().replace("_", "-").startsWith(want));
  return cands.find(v => v.lang.toLowerCase().startsWith(want + "-")) || cands[0] || null;
}
function showBubble(text) {
  bubble.textContent = text;
  bubble.classList.add("show");
  bubbleActiveUntil = performance.now() + 1800;
  clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => bubble.classList.remove("show"), 3800);
}
const talkInterval = () => ({ rare: 6000, normal: 3500, chatty: 2200 }[settings.talk] || 3500);
function say(key, opts = {}) {
  const dict = I18N[settings.lang];
  let text;
  if (dict.phrases[key]) {
    const arr = dict.phrases[key];
    text = arr[Math.floor(Math.random() * arr.length)];
  } else text = key;
  showBubble(text);
  const now = performance.now();
  if (!opts.force && now - lastSpokenAt < talkInterval()) return;
  lastSpokenAt = now;
  if (settings.voiceOn && "speechSynthesis" in window) {
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = settings.lang === "ru" ? "ru-RU" : "en-US";
      const v = pickVoice(settings.lang);
      if (v) u.voice = v;
      u.rate = settings.voiceRate;
      u.pitch = settings.voicePitch;
      u.onstart = () => { ellaSpeaking = true; };
      u.onend = u.onerror = () => { ellaSpeaking = false; };
      speechSynthesis.speak(u);
    } catch (e) {}
  }
}
function vibrate(ms) { if (settings.haptics && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
function chime() {
  if (!settings.chime) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = engine.ctx || new AC();
    const play = (f, ts) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      const t0 = ctx.currentTime + ts;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.25);
      o.connect(g); g.connect(ctx.destination);
      o.start(t0); o.stop(t0 + 0.3);
    };
    play(880, 0); play(1318.5, 0.09);
    if (!engine.ctx) setTimeout(() => ctx.close().catch(() => {}), 900);
  } catch (e) {}
}
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 3200);
}

/* ---------- tunings & strings ---------- */
const getTuning = (id) => PRESETS.find(p => p.id === id) || settings.customTunings.find(c => c.id === id) || PRESETS[0];
const tuningName = (tn) => tn.ru ? tn[settings.lang] : tn.name;
function buildStrings() {
  const tn = getTuning(settings.tuningId);
  strings = tn.notes.map(n => {
    const midi = noteToMidi(n);
    return { note: n, midi, freq: midiToFreq(midi, settings.a4) };
  });
  currentAuto = -1;
  buildChips();
  updateDom();
}
function refreshFreqs() { strings.forEach(s => { s.freq = midiToFreq(s.midi, settings.a4); }); }
function buildChips() {
  stringsRow.innerHTML = "";
  chipEls = [];
  autoChip = document.createElement("button");
  autoChip.className = "chip auto";
  autoChip.innerHTML = `<span class="n">${t("auto")}</span><span class="s">✦</span>`;
  autoChip.onclick = () => { mode = -1; currentAuto = -1; updateDom(); };
  stringsRow.appendChild(autoChip);
  strings.forEach((s, i) => {
    const num = strings.length - i;
    const b = document.createElement("button");
    b.className = "chip";
    b.innerHTML = `<span class="n">${s.note}</span><span class="s">${t("string")} ${num}</span>`;
    b.onclick = () => {
      mode = i;
      say(t("stringSay")(num, s.note), { force: true });
      updateDom();
    };
    stringsRow.appendChild(b);
    chipEls.push(b);
  });
}
function rebuildTuningSelect() {
  const cur = settings.tuningId;
  tuningSelect.innerHTML = "";
  for (const p of PRESETS) {
    const o = document.createElement("option");
    o.value = p.id; o.textContent = tuningName(p);
    tuningSelect.appendChild(o);
  }
  for (const c of settings.customTunings) {
    const o = document.createElement("option");
    o.value = c.id; o.textContent = "★ " + c.name;
    tuningSelect.appendChild(o);
  }
  tuningSelect.value = getTuning(cur).id;
  settings.tuningId = tuningSelect.value;
}
tuningSelect.onchange = () => {
  settings.tuningId = tuningSelect.value;
  saveSettings();
  mode = -1;
  buildStrings();
  say(t("tuningSay")(tuningName(getTuning(settings.tuningId))), { force: true });
};

/* ---------- detection & state machine ---------- */
function pickString(midi) {
  let best = 0, bestD = Infinity;
  strings.forEach((s, i) => {
    const d = Math.abs(midi - s.midi);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (mode !== -1) return clamp(mode, 0, strings.length - 1);
  if (currentAuto >= 0 && currentAuto !== best && currentAuto < strings.length) {
    const dCur = Math.abs(midi - strings[currentAuto].midi);
    if (dCur - bestD < 0.5) best = currentAuto; // hysteresis: half a semitone
  }
  currentAuto = best;
  return best;
}
function detect() {
  let res;
  if (settings.demo) {
    demoT += 0.05;
    const idx = Math.floor(demoT / 12) % strings.length;
    const cents = 42 * Math.sin(demoT * 0.33) + 6 * Math.sin(demoT * 1.9);
    res = { freq: strings[idx].freq * Math.pow(2, cents / 1200), rms: 0.07 + 0.02 * Math.sin(demoT * 3), clarity: 0.95 };
  } else {
    const gate = 0.02 * (1 - settings.sensitivity / 100) + 0.002;
    const clarityMin = 0.55 - settings.sensitivity * 0.003;
    res = engine.read(gate, clarityMin);
  }
  if (res.freq <= 0 || !strings.length) { state.signal = null; return; }
  const midi = 69 + 12 * Math.log2(res.freq / settings.a4);
  const idx = pickString(midi);
  let cents = (midi - strings[idx].midi) * 100;
  while (cents > 600) cents -= 1200;
  while (cents < -600) cents += 1200;
  state.signal = { freq: res.freq, midi, cents, idx, rms: res.rms };
}
function updateState(now) {
  if (!running) { ella.mood = "idle"; return; }
  const sig = state.signal;
  if (!sig) {
    ella.mood = "idle";
    state.dir = null;
    if (now - lastSignalAt > 1400 && (lastDir !== "idle" || now - lastSpokenAt > 15000)) { lastDir = "idle"; say("idle"); }
    return;
  }
  lastSignalAt = now;
  const tol = settings.tolerance;
  let dir;
  if (lastDir === "perfect") {
    dir = Math.abs(sig.cents) <= tol * 1.8 ? "perfect" : sig.cents < 0 ? "flat" : "sharp";
  } else {
    dir = sig.cents < -tol ? "flat" : sig.cents > tol ? "sharp" : "perfect";
  }
  state.dir = dir;
  if (dir !== lastDir) {
    lastDir = dir;
    say(dir, { force: true });
    if (dir === "perfect") { ella.celebrate(); chime(); vibrate(40); }
    else vibrate(12);
  } else if (dir !== "perfect" && now - lastSpokenAt > talkInterval()) {
    say(dir);
  } else if (dir === "perfect" && now - lastSpokenAt > 7000) {
    say("perfect");
  }
  ella.mood = dir === "perfect" ? "perfect" : "focus";
}
function updateDom() {
  const sig = state.signal;
  if (sig && strings.length) {
    const m = Math.round(sig.midi);
    const name = SHARP[((m % 12) + 12) % 12];
    const oct = Math.floor(m / 12) - 1;
    noteBig.innerHTML = name.replace("#", "<sup>#</sup>") + `<sub>${oct}</sub>`;
    const s = strings[sig.idx];
    targetLabel.innerHTML = `${t("target")}: <b>${s.note}</b> · ${s.freq.toFixed(1)} Hz`;
    freqLabel.textContent = sig.freq.toFixed(1) + " Hz";
    centsLabel.textContent = (sig.cents >= 0 ? "+" : "") + sig.cents.toFixed(0) + "¢";
    const dir = state.dir || (sig.cents < 0 ? "flat" : "sharp");
    hintPill.className = dir;
    hintPill.textContent = dir === "flat" ? "↑ " + t("tighten") : dir === "sharp" ? "↓ " + t("loosen") : "✓ " + t("perfect");
  } else {
    noteBig.textContent = "–";
    targetLabel.textContent = "—";
    freqLabel.textContent = "— Hz";
    centsLabel.textContent = "±0¢";
    hintPill.className = "";
    hintPill.textContent = t("playString");
  }
  chipEls.forEach((ch, i) => {
    ch.classList.toggle("active", sig ? sig.idx === i : mode === i);
    ch.classList.toggle("locked", !!sig && sig.idx === i && lastDir === "perfect");
  });
  if (autoChip) autoChip.classList.toggle("active", mode === -1);
}
function updateStatus() {
  statusText.textContent = settings.demo ? t("demoStatus") : t("listening");
  statusDot.classList.toggle("demo", settings.demo);
}

/* ---------- gauge ---------- */
function resizeGauge() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  gaugeW = gaugeCv.clientWidth || 320;
  gaugeH = gaugeCv.clientHeight || 150;
  gaugeCv.width = gaugeW * dpr;
  gaugeCv.height = gaugeH * dpr;
  gaugeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function drawGauge() {
  const ctx = gaugeCtx, W = gaugeW, H = gaugeH;
  ctx.clearRect(0, 0, W, H);
  const px = W / 2, py = H - 12, R = Math.min(W * 0.42, H - 40);
  if (R < 30) return;
  const a = (c) => (-90 + c * 0.9) * Math.PI / 180;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(255,255,255,0.18)";
  ctx.beginPath(); ctx.arc(px, py, R, a(-50), a(50)); ctx.stroke();
  const locked = lastDir === "perfect" && !!state.signal;
  ctx.lineWidth = 12;
  ctx.strokeStyle = hexToRgba(GOOD, locked ? 0.5 : 0.2);
  ctx.beginPath(); ctx.arc(px, py, R, a(-settings.tolerance), a(settings.tolerance)); ctx.stroke();
  for (let c = -50; c <= 50; c += 5) {
    const major = c % 10 === 0;
    const ang = a(c), ca = Math.cos(ang), sa = Math.sin(ang);
    const r1 = R - (major ? 10 : 6), r2 = R + (major ? 10 : 6);
    ctx.lineWidth = major ? 2 : 1;
    ctx.strokeStyle = c === 0 ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.3)";
    ctx.beginPath();
    ctx.moveTo(px + ca * r1, py + sa * r1);
    ctx.lineTo(px + ca * r2, py + sa * r2);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(244,238,252,0.55)";
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  for (const c of [-50, 0, 50]) {
    const ang = a(c);
    ctx.fillText(c === 0 ? "0" : c > 0 ? "+50" : "−50", px + Math.cos(ang) * (R + 22), py + Math.sin(ang) * (R + 22));
  }
  const col = locked ? GOOD : accentColor;
  const ang = a(clamp(needleCents, -50, 50));
  ctx.save();
  ctx.strokeStyle = col; ctx.lineWidth = 3.5; ctx.lineCap = "round";
  ctx.shadowColor = col; ctx.shadowBlur = locked ? 16 : 8;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(px + Math.cos(ang) * (R - 16), py + Math.sin(ang) * (R - 16));
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.arc(px, py, 5, 0, Math.PI * 2); ctx.fill();
}

/* ---------- main loop ---------- */
let last = performance.now(), detAcc = 0, domAcc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (running) {
    detAcc += dt;
    if (detAcc >= 0.05) { detAcc = 0; detect(); }
  }
  updateState(now);
  const targetCents = state.signal ? state.signal.cents : 0;
  needleCents += (targetCents - needleCents) * Math.min(1, dt * (12 - settings.smoothing * 0.09));
  lava.update(dt); lava.draw();
  const lookX = state.signal ? clamp(needleCents / 50, -1, 1) : Math.sin(now / 1000 * 0.7) * 0.5;
  const lookY = state.signal ? -0.1 : Math.sin(now / 1000 * 0.5) * 0.2;
  ella.update(dt, {
    lookX, lookY,
    rms: state.signal ? state.signal.rms : 0,
    speaking: ellaSpeaking || now < bubbleActiveUntil
  });
  ella.draw();
  drawGauge();
  domAcc += dt;
  if (domAcc >= 0.12) { domAcc = 0; updateDom(); }
  requestAnimationFrame(frame);
}

/* ---------- i18n & settings UI ---------- */
function applyI18n() {
  document.documentElement.lang = settings.lang;
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll("#langSeg button, #langSeg2 button").forEach(b => b.classList.toggle("active", b.dataset.lang === settings.lang));
  rebuildTuningSelect();
  buildChips();
  updateDom();
  updateStatus();
}
function applyColors() {
  const c = settings.colors;
  const root = document.documentElement.style;
  root.setProperty("--bg1", c.bg1);
  root.setProperty("--bg2", c.bg2);
  root.setProperty("--accent", c.accent);
  accentColor = c.accent;
  lava.colors = [c.blobA, c.blobB];
  ella.colors.a = c.blobA; ella.colors.b = c.blobB; ella.colors.accent = c.accent;
  document.querySelector('meta[name="theme-color"]').content = c.bg2;
  document.querySelectorAll(".palette-btn").forEach(b => b.classList.toggle("active", b.dataset.pal === settings.palette));
  document.querySelectorAll("[data-color]").forEach(inp => { inp.value = c[inp.dataset.color]; });
}
function buildPalettes() {
  const wrap = $("palettes");
  wrap.innerHTML = "";
  for (const id of Object.keys(PALETTES)) {
    const p = PALETTES[id];
    const b = document.createElement("button");
    b.className = "palette-btn";
    b.dataset.pal = id;
    b.innerHTML = `<span class="dots"><i style="background:${p.blobA}"></i><i style="background:${p.blobB}"></i><i style="background:${p.accent}"></i></span>${id[0].toUpperCase() + id.slice(1)}`;
    b.onclick = () => {
      settings.palette = id;
      settings.colors = { ...p };
      saveSettings();
      applyColors();
    };
    wrap.appendChild(b);
  }
}
const fmtVal = (key) => {
  const v = settings[key];
  if (key === "a4") return v + " Hz";
  if (key === "tolerance") return "±" + v;
  if (key === "voiceRate" || key === "voicePitch") return Number(v).toFixed(2);
  if (key === "blobSpeed") return Number(v).toFixed(1);
  if (key === "cubeScale") return Number(v).toFixed(2);
  return v;
};
const syncFns = [];
function bindSettings() {
  document.querySelectorAll("[data-set]").forEach(el => {
    const key = el.dataset.set;
    const sync = () => {
      if (el.type === "checkbox") el.checked = !!settings[key];
      else el.value = settings[key];
      const v = document.querySelector(`[data-val="${key}"]`);
      if (v) v.textContent = fmtVal(key);
    };
    el.addEventListener("input", () => {
      settings[key] = el.type === "checkbox" ? el.checked : el.tagName === "SELECT" ? el.value : parseFloat(el.value);
      saveSettings();
      sync();
      applySetting(key);
    });
    syncFns.push(sync);
  });
  document.querySelectorAll("[data-color]").forEach(inp => {
    inp.addEventListener("input", () => {
      settings.colors[inp.dataset.color] = inp.value;
      settings.palette = "custom";
      saveSettings();
      applyColors();
    });
  });
}
function syncAll() { syncFns.forEach(f => f()); }
function applySetting(key) {
  if (key === "a4") refreshFreqs();
  else if (key === "blobCount") { lava.count = settings.blobCount; lava.rebuild(); }
  else if (key === "blobSpeed") lava.speed = settings.blobSpeed;
  else if (key === "cubeOn") { ella.visible = settings.cubeOn; $("ellaWrap").style.display = settings.cubeOn ? "" : "none"; }
  else if (key === "cubeScale") ella.scale = settings.cubeScale;
  else if (key === "voiceOn") {
    if (!settings.voiceOn && "speechSynthesis" in window) { speechSynthesis.cancel(); ellaSpeaking = false; }
  }
  else if (key === "lang") applyI18n();
  else if (key === "demo") {
    updateStatus();
    if (!settings.demo && !engine.analyser && running) {
      engine.start().then(updateStatus).catch(() => {
        settings.demo = true; syncAll(); saveSettings(); updateStatus();
        toast(t("toastNoMic"));
      });
    }
  }
}

/* ---------- custom tunings ---------- */
function renderCustomList() {
  const list = $("customList");
  list.innerHTML = "";
  settings.customTunings.forEach(c => {
    const div = document.createElement("div");
    div.className = "custom-item";
    div.innerHTML = `<div class="info"><div class="nm"></div><div class="nt"></div></div>`;
    div.querySelector(".nm").textContent = c.name;
    div.querySelector(".nt").textContent = c.notes.join(" ");
    const del = document.createElement("button");
    del.textContent = "✕";
    del.setAttribute("aria-label", "delete");
    del.onclick = () => {
      settings.customTunings = settings.customTunings.filter(x => x.id !== c.id);
      if (settings.tuningId === c.id) { settings.tuningId = "guitar-std"; mode = -1; buildStrings(); }
      saveSettings();
      rebuildTuningSelect();
      renderCustomList();
      toast(t("toastDeleted"));
    };
    div.appendChild(del);
    list.appendChild(div);
  });
}
$("addTuningBtn").onclick = () => {
  const name = $("customName").value.trim() || (settings.lang === "ru" ? "Мой строй" : "My tuning");
  const notes = $("customNotes").value.trim().split(/[\s,;]+/).filter(Boolean);
  if (!notes.length || notes.length > 12 || !notes.every(n => noteToMidi(n) !== null)) {
    toast(t("toastBadNotes"));
    return;
  }
  const ct = { id: "c" + Date.now(), name, notes };
  settings.customTunings.push(ct);
  settings.tuningId = ct.id;
  saveSettings();
  rebuildTuningSelect();
  mode = -1;
  buildStrings();
  renderCustomList();
  $("customName").value = "";
  $("customNotes").value = "";
  toast(t("toastAdded"));
};

/* ---------- wiring ---------- */
document.querySelectorAll("#langSeg button, #langSeg2 button").forEach(b => {
  b.onclick = () => { settings.lang = b.dataset.lang; saveSettings(); applyI18n(); };
});
$("gearBtn").onclick = () => { sheet.classList.add("open"); sheetBackdrop.classList.add("open"); };
const closeSheet = () => { sheet.classList.remove("open"); sheetBackdrop.classList.remove("open"); };
$("closeSheet").onclick = closeSheet;
sheetBackdrop.onclick = closeSheet;
$("testVoiceBtn").onclick = () => say("hello", { force: true });
$("resetBtn").onclick = () => { localStorage.removeItem(STORE_KEY); location.reload(); };
$("startBtn").onclick = async () => {
  $("startBtn").disabled = true;
  try {
    await engine.start();
    settings.demo = false;
  } catch (e) {
    settings.demo = true;
    toast(t("toastNoMic"));
  }
  saveSettings();
  syncAll();
  running = true;
  lastSignalAt = performance.now();
  lastDir = "idle";
  startOverlay.classList.add("hidden");
  updateStatus();
  say("hello", { force: true });
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden && "speechSynthesis" in window) { speechSynthesis.cancel(); ellaSpeaking = false; }
});
let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { lava.resize(); ella.resize(); resizeGauge(); }, 150);
});

/* ---------- init ---------- */
buildPalettes();
bindSettings();
syncAll();
applyColors();
lava.speed = settings.blobSpeed;
lava.count = settings.blobCount;
lava.rebuild();
ella.visible = settings.cubeOn;
ella.scale = settings.cubeScale;
$("ellaWrap").style.display = settings.cubeOn ? "" : "none";
applyI18n();
buildStrings();
renderCustomList();
updateStatus();
resizeGauge();
requestAnimationFrame(frame);
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
