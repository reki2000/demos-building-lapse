// 音源ファイルを使わず、Web Audio で曲を合成して鳴らす
import { MUSIC } from '../music.js';
const STEP = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const midi = s => { const m = /^([a-g])([#b]?)(\d)$/.exec(s); if (!m) throw new Error('音名が不正: ' + s); return STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (+m[3] + 1); };
const hz = m => 440 * 2 ** ((m - 69) / 12);
// 譜面を読む。小節線の位置で拍数が合わなければ誤り
export function parse(s, bar, shift = 0) {
  const out = []; let at = 0, d = 1;
  for (const w of s.trim().split(/\s+/)) {
    if (w === '|') { if (Math.abs(at / bar - Math.round(at / bar)) > 1e-6) throw new Error(`小節の拍数が合わない: ${at}拍目`); continue; }
    const [n, l] = w.split(':'); if (l) d = +l; if (!(d > 0)) throw new Error('長さが不正: ' + w); if (n !== '-') out.push({ at, d, n: n.split('+').map(q => midi(q) + shift) }); at += d;
  }
  if (Math.abs(at / bar - Math.round(at / bar)) > 1e-6) throw new Error(`末尾の拍数が合わない: ${at}拍`);
  return { notes: out, len: at };
}
// 一巡ぶんの音を、時刻順に並べる
export function score(id) {
  const m = MUSIC[id], q = 60 / m.bpm, P = {}, ev = []; let t = 0;
  for (const k in m.parts) P[k] = parse(m.parts[k].notes, m.bar, m.parts[k].shift);
  for (const f of m.form) {
    const ks = f.split(' '), len = Math.max(...ks.map(k => P[k].len));
    for (const k of ks) { if (len % P[k].len) throw new Error(`${id}: ${k} の長さが節に合わない`); for (let o = 0; o < len; o += P[k].len) for (const e of P[k].notes) ev.push({ t: (t + o + e.at) * q, d: e.d * q, n: e.n, p: m.parts[k], v: (o + e.at) % m.bar === 0 ? 1 : .82 }); }
    t += len;
  }
  ev.sort((a, b) => a.t - b.t); let s = 7; for (const e of ev) { s = s * 16807 % 2147483647; e.t += s / 2147483647 * .014; e.v *= .9 + s % 1000 / 5000; } // わずかなゆらぎ
  return { ev, len: t * q, m };
}
// 弦をはじく音：[高音の減り, 余韻の秒数, 明るさ]
const PLUCK = { lute: [.5, 1.7, .5], harp: [.5, 3, .32], koto: [.5, 2.6, .85], piano: [.5, 1.8, .6] };
// 伸ばす音：倍音の強さ、立ち上がり、余韻、ビブラート、息
const WAVE = {
  flute: { g: .6, h: [1, .3, .1, .03], a: .05, r: .12, vib: 5, dep: 7, air: .05 }, ney: { g: .5, h: [1, .16, .22, .05, .04], a: .1, r: .2, vib: 4.4, dep: 13, air: .11 },
  fiddle: { h: [1, .6, .5, .35, .28, .2, .14, .1], a: .08, r: .14, vib: 5.6, dep: 10, lp: 3200 }, reed: { h: [.7, .5, .8, .35, .5, .2, .25, .1], a: .03, r: .08, vib: 5, dep: 6, lp: 2600 },
  accordion: { h: [1, .55, .5, .3, .3, .16, .12], a: .04, r: .09, det: [-7, 6], lp: 3600 }, brass: { h: [1, .8, .65, .5, .36, .25, .16, .1], a: .07, r: .16, lp: 1500, sweep: 1 },
  organ: { g: .7, h: [1, .6, .22, .35, .06, .12, 0, .16], a: .05, r: .3, det: [-2, 2] }, choir: { h: [1, .8, .7, .55, .45, .35, .28, .22, .18, .14, .1, .08], a: .16, r: .4, vib: 4.8, dep: 9, det: [-8, 7], form: 1 },
  sho: { h: [1, .3, .35, .1, .14], a: .9, r: 1.2, det: [-2, 2] }, pad: { g: .6, h: [1, .5, .33, .2, .15, .1], a: .7, r: .9, det: [-5, 5], lp: 900 }, synth: { h: [1, .5, .33, .25, .2, .16], a: .01, r: .12, lp: 1500, fall: .25 }, bass: { h: [1, .5, .25, .1], a: .012, r: .08, lp: 600, fall: .5 }, ep: { h: [1, .12, .04, .1], a: .005, r: .3, fall: .9 },
};
export class Player {
  constructor(ctx, out) { this.c = ctx; this.out = out; this.buf = new Map(); this.wave = {}; const n = ctx.sampleRate, b = this.noise = ctx.createBuffer(1, n, n), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
  // 曲ごとの出口。残響の量も曲で変える
  bus(m) {
    const c = this.c, g = c.createGain(), wet = c.createGain(), v = c.createConvolver(); if (!this.ir) { const n = Math.floor(c.sampleRate * 2.4), b = this.ir = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const e = (1 - i / n) ** 3.2; l += (Math.random() * 2 - 1 - l) * (.15 + .5 * e); d[i] = l * e; } } }
    v.buffer = this.ir; wet.gain.value = m.room; const inp = c.createGain(); inp.gain.value = m.vol; inp.connect(g); inp.connect(v).connect(wet).connect(g); g.connect(this.out); return { inp, g, pans: new Map() };
  }
  pan(b, p) { let q = b.pans.get(p); if (!q) { q = this.c.createStereoPanner(); q.pan.value = p; q.connect(b.inp); b.pans.set(p, q); } return q; }
  pluck(k, m) {
    const id = k + m; let b = this.buf.get(id); if (b) return b; const [, sec, br] = PLUCK[k], sr = this.c.sampleRate, f = hz(m), P = sr / f - .5, N = Math.floor(P - .1), fr = P - N, ap = (1 - fr) / (1 + fr), n = Math.floor(sr * sec * 1.15), g = Math.min(.9999, 10 ** (-3 / (f * sec * Math.min(1.4, (330 / f) ** .3))));
    b = this.c.createBuffer(1, n, sr); const y = b.getChannelData(0), r = new Float32Array(N); let l = 0, s = m * 7919 + 1, px = 0, py = 0, pr = 0, mean = 0; for (let i = 0; i < N; i++) { s = s * 16807 % 2147483647; l += (s / 1073741824 - 1 - l) * br; r[i] = l; mean += l / N; } let mx = 0; for (let i = 0; i < N; i++) mx = Math.max(mx, Math.abs(r[i] -= mean));
    for (let i = 0, j = 0; i < n; i++) { const o = r[j], x = (o + pr) * .5 * g; pr = o; py = ap * x + px - ap * py; px = x; r[j] = py; if (++j === N) j = 0; y[i] = o / mx * Math.min(1, i / 40, (n - i) / (sr * .1)); }
    this.buf.set(id, b); return b;
  }
  env(at, peak, a, hold, r) { const g = this.c.createGain(), q = g.gain; q.setValueAtTime(0, at); q.linearRampToValueAtTime(peak, at + a); q.setValueAtTime(peak, at + Math.max(a, hold)); q.linearRampToValueAtTime(0, at + Math.max(a, hold) + r); return g; }
  hit(at, v, to, { f, q = 1, type = 'bandpass', d }) { const c = this.c, s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; l.type = type; l.frequency.value = f; l.Q.value = q; g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.0005, at + d); s.connect(l).connect(g).connect(to); s.start(at, at * 7.3 % .5); s.stop(at + d); }
  thump(at, v, to, f0, f1, d) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + d * .3); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + .003); g.gain.exponentialRampToValueAtTime(.0005, at + d); o.connect(g).connect(to); o.start(at); o.stop(at + d); }
  play(e, at, b) {
    const { inst: k, gain, pan } = e.p, to = this.pan(b, pan), v = gain * e.v;
    for (const m of e.n) {
      const f = hz(m), c = this.c;
      if (PLUCK[k]) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.pluck(k, m); g.gain.value = v * 1.9; s.connect(g).connect(to); s.start(at); }
      else if (k === 'drum') { const hi = m > 42; this.thump(at, v * (hi ? .6 : 1), to, f * 1.7, f * (hi ? 1.3 : 1), hi ? .22 : .55); this.hit(at, v * (hi ? .5 : .25), to, { f: hi ? 1400 : 500, d: .06 }); }
      else if (k === 'kick') this.thump(at, v, to, 150, 48, .3);
      else if (k === 'snare') { this.hit(at, v, to, { f: 2200, q: .6, d: .17 }); this.thump(at, v * .6, to, 260, 180, .1); }
      else if (k === 'hat') this.hit(at, v, to, { f: 7000, type: 'highpass', d: .05 });
      else if (k === 'wood') { this.thump(at, v, to, f * 2, f * 1.9, .09); this.hit(at, v * .6, to, { f: f * 3, q: 4, d: .04 }); }
      else if (k === 'bell') for (const [r, a, d] of [[.5, .5, 7], [1, 1, 5.5], [1.19, .5, 4], [1.5, .3, 3], [2, .45, 2.6], [2.74, .2, 1.6], [3.76, .12, .9]]) this.thump(at, v * a * .5, to, f * r, f * r, d);
      else this.tone(WAVE[k], k, f, at, e.d, v, to);
    }
  }
  tone(w, k, f, at, d, v, to) {
    v *= w.g || 1; const c = this.c, end = at + Math.max(w.a, d * .97) + w.r + .05, wave = this.wave[k] ||= c.createPeriodicWave(new Float32Array(w.h.length + 1), new Float32Array([0, ...w.h])), g = this.env(at, v, w.a, d * .97, w.r), det = w.det || [0]; let to_ = g;
    if (w.fall) { g.gain.cancelScheduledValues(at); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + w.a); g.gain.setTargetAtTime(0, at + w.a, w.fall); g.gain.setTargetAtTime(0, at + d, w.r / 3); }
    if (w.lp) { const l = c.createBiquadFilter(), top = Math.max(w.lp, f * 2); l.frequency.value = top; if (w.sweep) { l.frequency.setValueAtTime(f * 1.5, at); l.frequency.linearRampToValueAtTime(top + f, at + .12); l.frequency.linearRampToValueAtTime(top, at + .5); } l.connect(g); to_ = l; }
    if (w.form) { to_ = c.createGain(); for (const [q, a, Q] of [[640, 1, 5], [1080, .7, 7], [2500, .25, 9]]) { const l = c.createBiquadFilter(), h = c.createGain(); l.type = 'bandpass'; l.frequency.value = q; l.Q.value = Q; h.gain.value = a * 2; to_.connect(l).connect(h).connect(g); } const h = c.createGain(); h.gain.value = .3; to_.connect(h).connect(g); }
    let lfo; if (w.vib) { const o = c.createOscillator(); lfo = c.createGain(); o.frequency.value = w.vib; lfo.gain.setValueAtTime(0, at); lfo.gain.linearRampToValueAtTime(w.dep, at + .5); o.connect(lfo); o.start(at); o.stop(end); }
    for (const q of det) { const o = c.createOscillator(); o.setPeriodicWave(wave); o.frequency.value = f; o.detune.value = q; lfo?.connect(o.detune); o.connect(to_); o.start(at); o.stop(end); }
    if (w.air) { const s = c.createBufferSource(), l = c.createBiquadFilter(), h = c.createGain(); s.buffer = this.noise; s.loop = true; l.type = 'bandpass'; l.frequency.value = f * 2; l.Q.value = 1.5; h.gain.value = w.air * 3; s.connect(l).connect(h).connect(g); s.start(at); s.stop(end); }
    g.connect(to);
  }
}
const AHEAD = 1.6, EVERY = 350;
export class Bgm {
  constructor(on, vol, changed) { this.on = on; this.vol = vol; this.changed = changed; this.id = null; }
  get sounding() { return this.on && this.c?.state === 'running'; }
  // ブラウザは操作があるまで音を出させないので、最初の操作で呼ぶ
  start() {
    if (!this.on) return; if (!this.c) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { this.c = new A({ latencyHint: 'playback' }); } catch { return; } const l = this.c.createDynamicsCompressor(); l.threshold.value = -10; l.ratio.value = 8; this.master = this.c.createGain(); this.master.gain.value = this.vol; this.master.connect(l).connect(this.c.destination); this.p = new Player(this.c, this.master); this.c.onstatechange = () => this.changed(); }
    if (this.c.state !== 'running' && !document.hidden) this.c.resume().catch(() => {}); if (!this.timer) this.timer = setInterval(() => this.tick(), EVERY); this.cue();
  }
  stop() { this.on = false; clearInterval(this.timer); this.timer = 0; this.fade(); this.c?.suspend(); this.changed(); }
  volume(v) { this.vol = v; this.master?.gain.setTargetAtTime(v, this.c.currentTime, .05); }
  hide(h) { if (this.c && this.on) h ? this.c.suspend() : this.c.resume().catch(() => {}); }
  fade() { const b = this.b, c = this.c; this.b = null; this.now = null; if (!b) return; b.g.gain.cancelScheduledValues(c.currentTime); b.g.gain.setValueAtTime(b.g.gain.value, c.currentTime); b.g.gain.linearRampToValueAtTime(0, c.currentTime + .7); setTimeout(() => b.g.disconnect(), 1500); }
  cue(id = this.id) { this.id = id; if (!this.c || !this.on || !id || this.now === id) return; this.fade(); this.now = id; this.p.buf.clear(); this.s = score(id); this.b = this.p.bus(this.s.m); this.at = this.c.currentTime + .9; this.i = 0; this.tick(); }
  tick() {
    if (!this.b || this.c.state !== 'running') return; const now = this.c.currentTime, s = this.s;
    for (;;) { if (this.i >= s.ev.length) { this.i = 0; this.at += s.len; } const e = s.ev[this.i], t = this.at + e.t; if (t > now + AHEAD) break; if (t < now) this.at += now - t + .05; else { this.p.play(e, t, this.b); this.i++; } } // 処理が遅れたら、曲ごと後ろへずらす
  }
}
