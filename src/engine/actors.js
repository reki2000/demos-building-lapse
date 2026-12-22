// 作業員・運搬・揚重機。配置は現在時刻の工程から決め、動きは再生クロックで進める。
import { MAT, rgb, rand, beamPts, boxPts, add, sub, mul, norm, clamp, mix } from './geom.js';
import { bisect } from './plan.js';
const COATS = { old: ['#8a6a4a', '#6d7a5a', '#94553f', '#5f7384', '#a58a5c', '#7b6a78', '#b9a37a'], egypt: ['#b98458', '#a87448', '#e4dbc4', '#c08a5c'], jp: ['#34506e', '#4b5f52', '#6e5a44', '#2f3f5a', '#8a8066'], modern: ['#e0702a', '#cfd64a', '#3f6fa8', '#e8e6dc', '#e0702a'] };
const HATS = { old: .62, egypt: .12, jp: .72, modern: .97 };

export class Actors {
  constructor(plan) {
    this.plan = plan; this.style = plan.meta.era; this.n = plan.meta.crew; this.data = new Float32Array(12 * 900); this.np = 0; this.w = []; this.cr = plan.cranes.map(() => ({ a: null, r: 0, y: 0, until: 0, el: null, ph: 0 })); this.clock = 0; this.lastT = -1;
  }
  person(x, y, z, heading, phase, pose, seed, s = 1) {
    if (this.np >= 900) return; const d = this.data, i = this.np++ * 12, c = rgb(COATS[this.style][Math.floor(rand(seed, 5) * COATS[this.style].length)]);
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = s; d[i + 4] = heading; d[i + 5] = phase; d[i + 6] = pose; d[i + 7] = 0; d[i + 8] = c[0] / 255; d[i + 9] = c[1] / 255; d[i + 10] = c[2] / 255; d[i + 11] = HATS[this.style] * (.85 + rand(seed, 9) * .2);
  }
  front(p, t, seed) {
    const l = p.tasks; let e;
    if (l.length) { p.sorted?.at === this.plan.scale || (p.sorted = l.map(q => q.t0), p.sorted.at = this.plan.scale); const i = bisect(p.sorted, t) - 1; if (i >= 0) e = l[Math.max(0, i - Math.floor(seed * Math.min(p.par, 24)))]; }
    if (p.rms.length && (!e || seed > .6)) { const i = p.rms.findIndex(q => q.tr > t); if (i >= 0) e = p.rms[Math.min(p.rms.length - 1, i + Math.floor(seed * p.par))]; }
    return e;
  }
  spot(e, t, i) {
    if (e.stand) { const s = e.stand(i); return { p: s, h: s[3] ?? 0 }; }
    const cx = (e.lo[0] + e.hi[0]) / 2, cz = (e.lo[2] + e.hi[2]) / 2, hx = (e.hi[0] - e.lo[0]) / 2, hz = (e.hi[2] - e.lo[2]) / 2;
    for (let k = 0; k < 7; k++) {
      const a = Math.random() * 6.283, o = k < 4 ? .55 + Math.random() * .8 : -.2 - Math.random() * .8; let x = Math.cos(a) * (hx + o), z = Math.sin(a) * (hz + o);
      if (Math.random() < .5) x = clamp(x * 1.5, -hx - Math.abs(o), hx + Math.abs(o));
      x += cx; z += cz; const y = this.plan.support(x, z, e.hi[1] + .35, t);
      if (y > -900 && y >= e.lo[1] - 2.6) return { p: [x, y, z], h: Math.atan2(cx - x, cz - z) };
    }
  }
  step(t, dt, mesh) {
    this.clock += dt; this.np = 0; const c = this.clock, plan = this.plan, act = plan.active(t), jump = Math.abs(t - this.lastT) > plan.total * .02; this.lastT = t;
    const W = act.reduce((s, p) => s + p.crew, 0);
    for (let i = 0; i < this.n; i++) {
      const w = this.w[i] ||= { until: 0, p: null, s: 0 };
      if (c >= w.until || jump) {
        w.until = c + 1.6 + Math.random() * 3; w.old = w.p; let r = Math.random() * W, p = act.find(q => (r -= q.crew) < 0), e = p && this.front(p, t, Math.random()); const s = e && this.spot(e, t, i);
        w.p = s ? s.p : null; w.h = s ? s.h : 0; w.s = 0; if (!s) w.until = c + .3; w.el = e;
      }
      if (w.p && (w.el.tr > t || w.el.lo[1] > .1)) { w.s = Math.min(1, w.s + dt * 7); this.person(w.p[0], w.p[1], w.p[2], w.h, c * 5 + i * 1.7, w.s < 1 ? 1 : 0, i, .25 + .75 * w.s); }
    }
    const pt = (l, s) => { for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (s <= d || i === l.length - 2) { const f = clamp(s / (d || 1), 0, 1); return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f), Math.atan2(b[0] - a[0], b[2] - a[2])]; } s -= d; } };
    plan.hauls.forEach((h, hi) => {
      if (!h.during.some(id => act.some(p => p.id === id))) return;
      const path = typeof h.path === 'function' ? h.path(t) : h.path; if (!path || path.length < 2) return;
      let L = 0; for (let i = 1; i < path.length; i++) L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]);
      const v = h.speed || { carry: 1.7, cart: 1.5, sledge: 1.6, truck: 9 }[h.kind], n = Math.max(1, Math.round(h.n * clamp(this.n / plan.meta.crew, .3, 2)));
      for (let i = 0; i < n; i++) {
        const s0 = (c * v + i * 2 * L / n + hi * 13) % (2 * L), back = s0 > L, s = back ? 2 * L - s0 : s0, q = pt(path, s); let [x, y, z, a] = q; if (back) a += Math.PI;
        const fx = Math.sin(a), fz = Math.cos(a), sx = fz, sz = -fx, off = h.kind === 'truck' ? 2 : h.kind === 'sledge' ? (back ? 2.4 : -1.2) : .7; x += sx * off; z += sz * off;
        const seed = i + hi * 31, ph = c * (h.kind === 'truck' ? 0 : 7) + i * 2, L3 = (u, vv, ww) => [x + fx * ww + sx * u, y + vv, z + fz * ww + sz * u];
        const bx = (m, u, vv, ww, su, sv, sw, col) => mesh.hex(boxPts(L3(u, vv, ww), [su, sv, sw], a), rgb(col), MAT[m][0], [fx, 0, fz]);
        const wheel = (u, ww, r, col = '#5b4430') => mesh.cyl(L3(u - .06, r, ww), L3(u + .06, r, ww), r, r, rgb(col), 0, 9);
        const lc = h.load || '#c9b994', lm = h.mat || 'plain';
        if (h.kind === 'carry') { this.person(x, y, z, a, ph, back ? 1 : 3, seed); if (!back) h.long ? mesh.hex(boxPts(L3(.25, 1.35, 0), [.14, .14, 3.2], a), rgb(lc), MAT[lm][0], [fx, 0, fz]) : bx(lm, 0, 1.05, .42, .5, .3, .34, lc); }
        else if (h.kind === 'cart') {
          this.person(...L3(-.9, 0, 1.2), a, ph, 1, seed);
          bx('wood', 0, .75, -1.6, 1.3, .14, 2.4, '#8a6842'); wheel(-.75, -1.6, .55); wheel(.75, -1.6, .55); bx('wood', 0, .75, .3, .1, .08, 1.8, '#7b5c3a');
          if (!back) h.long ? bx(lm, 0, 1, -1.5, .7, .4, 4, lc) : bx(lm, 0, 1.12, -1.6, 1, .6, 1.7, lc);
          bx('plain', 0, 1, 1.5, .62, .7, 1.7, '#6b5140'); bx('plain', 0, 1.25, 2.6, .34, .4, .6, '#5d4636'); for (const u of [-.2, .2]) for (const ww of [.9, 2.1]) mesh.cyl(L3(u, 0, ww + Math.sin(ph + ww * 3 + u) * .15), L3(u, .7, ww), .07, .09, rgb('#5d4636'), 0, 5);
        } else if (h.kind === 'sledge') {
          const team = h.team || 12, long = team / 2 * 1.05; if (!back) { bx('wood', 0, .16, 0, 1.4, .3, 2.6, '#7d5e3c'); bx(lm, 0, .95, 0, 1.25, 1.2, 1.9, lc); } else bx('wood', 0, .16, 0, 1.4, .3, 2.6, '#7d5e3c');
          for (let k = 0; k < team; k++) { const u = k % 2 ? .55 : -.55, ww = 2.4 + (k >> 1) * 1.05; const g = pt(path, clamp(back ? s - ww : s + ww, 0, L)); this.person(x + sx * u + fx * ww, Math.abs(g[1] - y) < ww ? g[1] : y, z + sz * u + fz * ww, a, ph + k, back ? 1 : 2, seed * 17 + k); }
          if (!back) for (const u of [-.4, .4]) mesh.hex(beamPts(L3(u, .4, 1.2), L3(u, 1.05, 1.6 + long), .05), rgb('#c2a878'), 0);
        } else if (h.kind === 'truck') {
          const mix_ = h.load === 'mixer'; bx('plain', 0, .75, -1, 2.3, .4, 7.4, '#3c4246'); bx('plain', 0, 1.8, 2.2, 2.4, 2, 1.9, h.cab || '#d8dcd6'); bx('plain', 0, 2.05, 3.17, 2.1, .8, .06, '#26343c');
          for (const ww of [1.9, -2.2, -3.4]) for (const u of [-1.05, 1.05]) mesh.cyl(L3(u - .16, .5, ww), L3(u + .16, .5, ww), .5, .5, rgb('#222527'), 0, 10);
          if (mix_) mesh.cyl(L3(0, 1.9, .8), L3(0, 2.6, -4.2), 1.15, .7, rgb('#c9ccc4'), 0, 10); else if (h.load === 'dump') { bx('plain', 0, 1.7, -1.9, 2.4, 1.3, 5, '#b9862c'); if (!back) bx('soil', 0, 2.45, -1.9, 2.1, .5, 4.5, '#7d6040'); } else if (!back) bx(h.mat || 'steel', 0, 1.3, -1.6, 1.7, .6, 6, h.load || '#8b4a38');
        }
      }
    });
    plan.cranes.forEach((k, i) => { const a = plan.at(k.from), b = k.to ? plan.at(k.to) : plan.total; if (t >= a && t < b) this.crane(k, this.cr[i], t, dt, act, mesh, i); });
    for (const f of plan.dyns) f(mesh, t, c, this, act);
  }
  crane(k, s, t, dt, act, mesh, idx) {
    const c = this.clock, base = typeof k.base === 'function' ? k.base(t) : k.base || 0, H = k.h, reach = k.reach, top = base + H, x = k.x, z = k.z;
    if (c >= s.until || !s.el) {
      s.until = c + 2.2 + rand(idx, Math.floor(c)) * 1.6; s.el = null; const ps = act.filter(p => !k.serves || k.serves.includes(p.id));
      for (let q = 0; q < 14 && ps.length && !s.el; q++) { const e = this.front(ps[q % ps.length], t, Math.random()); if (!e) continue; const d = Math.hypot((e.lo[0] + e.hi[0]) / 2 - x, (e.lo[2] + e.hi[2]) / 2 - z); if (d <= reach && d > reach * .12 && e.hi[1] < top + reach * .7) s.el = e; }
      s.pick = !s.pick; s.busy = !!s.el;
    }
    let a = s.a ?? 0, r = s.r || reach * .6, y = s.y || base + 2;
    if (s.el) { const e = s.el, px = s.pick && k.yard ? k.yard[0] : (e.lo[0] + e.hi[0]) / 2, pz = s.pick && k.yard ? k.yard[1] : (e.lo[2] + e.hi[2]) / 2; let g = Math.atan2(px - x, pz - z) - a; g = Math.atan2(Math.sin(g), Math.cos(g)); if (s.a === null) { a += g; } else a += clamp(g, -dt * 1.1, dt * 1.1); r += clamp(clamp(Math.hypot(px - x, pz - z), reach * .25, reach) - r, -dt * reach * .5, dt * reach * .5); const ty = s.pick ? 1.5 : e.hi[1] + 1; y += clamp(ty - y, -dt * H * .9, dt * H * .9); }
    s.a = a; s.r = r; s.y = y;
    const fx = Math.sin(a), fz = Math.cos(a), P = (u, v, w) => [x + fx * w + fz * u, v, z + fz * w - fx * u], bm = (p, q, w, col, m = 'metal') => mesh.hex(beamPts(p, q, w), rgb(col), MAT[m][0], norm(sub(q, p)));
    const lattice = (p, q, w, col, n) => { const d = sub(q, p), ax = Math.abs(d[1]) > Math.hypot(d[0], d[2]) ? [fx, 0, fz] : norm([-d[0] * d[1], d[0] * d[0] + d[2] * d[2], -d[2] * d[1]]), sd = [fz, 0, -fx], cn = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(sd, i * w / 2), mul(ax, j * w / 2))), th = w * .11; for (const o of cn) bm(add(p, o), add(q, o), th, col); for (let i = 0; i < n; i++) { const g = i / n, h = (i + 1) / n; for (let e = 0; e < 4; e++) { const o1 = cn[e], o2 = cn[(e + 1) % 4]; bm(add(add(p, mul(d, g)), i % 2 ? o1 : o2), add(add(p, mul(d, h)), i % 2 ? o2 : o1), th * .6, col); } } };
    const rope = (p, q, w = .05) => bm(p, q, w, '#3a3630', 'plain'), hook = q => { const f = [q[0], y, q[2]]; rope(q, [f[0], f[1] + .4, f[2]], k.type === 'tower' ? .1 : .05); if (!s.pick || Math.abs(y - 1.5) > 1) mesh.hex(boxPts(f, k.type === 'tower' ? [2.4, .6, .8] : [.9, .55, .65], a), rgb(k.load || '#c9b994'), MAT[k.mat || 'plain'][0]); };
    if (k.type === 'tower') { // 起伏ジブ式クライミングクレーン
      const col = k.color || '#c8452f', tip = P(0, 0, r); lattice([x, base, z], [x, top, z], 2.1, col, Math.round(H / 3)); const piv = P(0, top + 1.5, 1.2), up = Math.sqrt(Math.max(4, reach * reach * 1.05 - r * r)), T = [tip[0], top + 1.5 + up, tip[2]];
      mesh.hex(boxPts(P(0, top + 1, -2.2), [3.2, 1.6, 7.5], a), rgb('#d9d6cc'), 0); mesh.hex(boxPts(P(0, top + 1.8, -5.4), [3.4, 2.4, 1.8], a), rgb('#7f8486'), 0); mesh.hex(boxPts(P(2, top + 2.3, 1), [1.4, 2, 1.8], a), rgb('#4f6b77'), 0);
      lattice(piv, T, 1.4, col, 12); const mt = P(0, top + 10, -3); bm(P(0, top + 1.5, -1), mt, .3, col); bm(P(0, top + 1.5, -5), mt, .3, col); rope(mt, T, .12); hook(T);
    } else if (k.type === 'tread') { // 踏み車クレーン
      const T = P(0, top, r), wr = k.wheel || 2.1, w = '#8d6a42', m = 'wood'; for (const [u, v] of [[-1.4, -1.6], [1.4, -1.6], [1.4, 1.4], [-1.4, 1.4]]) { bm(P(u, base, v), P(u * .25, base + H * .55, v * .2), .24, w, m); bm(P(u, base + .15, v), P(-u, base + .15, v), .24, w, m); bm(P(u, base + .15, v), P(u, base + .15, -v), .24, w, m); }
      const J = P(0, base + H * .5, 0); bm(J, T, .34, w, m); bm(P(0, base, -.2), P(0, base + H * .72, -.2), .34, w, m); rope(P(0, base + H * .72, -.2), T, .06); const C = P(0, base + wr + .25, -2.2 - wr * .3), n = 12, rot = s.busy ? c * 1.3 : 0;
      for (const u of [-.55, .55]) for (let i = 0; i < n; i++) { const q = i / n * 6.283 + rot, q2 = (i + 1) / n * 6.283 + rot, o = g => add(C, add([fz * u, Math.sin(g) * wr, -fx * u], [fx * Math.cos(g) * wr, 0, fz * Math.cos(g) * wr])); bm(o(q), o(q2), .14, w, m); if (i % 3 === 0) bm(add(C, [fz * u, 0, -fx * u]), o(q), .09, w, m); }
      this.person(C[0], C[1] - wr + .05, C[2], a, c * 6, 1, idx + 70); rope(C, P(0, base + H * .72, -.2)); hook(T);
    } else if (k.type === 'gin') { // 二又
      const w = '#94704a', T = P(0, top, r); bm(P(-1.6, base, r * .35), T, .2, w, 'wood'); bm(P(1.6, base, r * .35), T, .2, w, 'wood'); rope(T, P(0, base, -H * .7)); rope(T, P(-3, base, -H * .55)); rope(T, P(3, base, -H * .55)); mesh.cyl(P(-1.2, base + .8, r * .3), P(1.2, base + .8, r * .3), .16, .16, rgb(w), 3, 8); for (const u of [-1.9, 1.9]) this.person(...P(u, base, r * .3 - .5), a, c * 5, 0, idx + 80 + u); hook(T);
    } else if (k.type === 'crawler') {
      const col = k.color || '#d9a12c'; for (const u of [-1.9, 1.9]) mesh.hex(boxPts(P(u, base + .55, 0), [.9, 1.1, 6.4], a), rgb('#2d3032'), 0); mesh.hex(boxPts(P(0, base + 2, -1.3), [3.2, 2, 5.4], a), rgb(col), 0); mesh.hex(boxPts(P(-1.1, base + 2.3, 1.8), [1.1, 1.9, 1.5], a), rgb('#3d5560'), 0);
      const p0 = P(0, base + 2, 1.4), T = P(0, base + Math.sqrt(Math.max(9, H * H - (r - 1) ** 2)), r); lattice(p0, T, 1.1, col, 10); rope(P(0, base + 5, -3), T, .09); bm(P(0, base + 3, -2), P(0, base + 5, -3), .2, col); hook(T);
    } else if (k.type === 'excavator') {
      const q = Math.sin(c * 1.4 + idx) * .5 + .5, px = x + Math.sin(c * .06 + idx * 2) * reach * .8, pz = z + Math.cos(c * .05 + idx) * reach * .5, aa = c * .35 + idx * 2, F = Math.sin(aa), G = Math.cos(aa), Q = (u, v, w) => [px + F * w + G * u, base + v, pz + G * w - F * u];
      for (const u of [-1.2, 1.2]) mesh.hex(boxPts(Q(u, .45, 0), [.6, .9, 4], aa), rgb('#2d3032'), 0); mesh.hex(boxPts(Q(0, 1.8, -.6), [2.6, 1.5, 3.4], aa), rgb('#dba52d'), 0); mesh.hex(boxPts(Q(-.8, 2.6, .6), [.9, 1.5, 1.3], aa), rgb('#38505a'), 0);
      const e = Q(.3, 4.6 + q, 3.6), g = Q(.3, .6 + q * 2.2, 6 - q); bm(Q(.3, 1.8, 1), e, .42, '#dba52d'); bm(e, g, .32, '#dba52d'); mesh.hex(boxPts(g, [1.1, .8, .9], aa), rgb('#3d3d3b'), 0);
    } else if (k.type === 'rig') {
      const px = x + (Math.floor(c / 3 + idx) % 4 - 1.5) * reach * .5, pz = z + (Math.floor(c / 12 + idx) % 3 - 1) * reach * .4; mesh.hex(boxPts([px, base + .5, pz], [3.6, 1, 5]), rgb('#2d3032'), 0); mesh.hex(boxPts([px, base + 1.9, pz - .6], [3, 1.8, 5]), rgb('#3b78a0'), 0); mesh.hex(boxPts([px, base + 11, pz + 3], [.8, 22, .9]), rgb('#c9ccc8'), 17); mesh.cyl([px, base - 1, pz + 3.8], [px, base + 14, pz + 3.8], .5, .5, rgb('#74706a'), 17, 8);
    }
  }
}
