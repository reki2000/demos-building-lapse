// 施工計画: 部材の形状と、いつ取り付け／撤去するかを同じ場所に記述する。
// 日程は日単位で組み、最後に crew.js が人の動きに合わせた秒へ置き換える。
// 画面の状態は時刻だけの関数なので、シークしても必ず同じ現場になる。
import { Mesh, MAT, rgb, rand, add, sub, mul, norm, lerp, boxPts, beamPts, clamp } from './geom.js';
import { assign } from './crew.js';
import { lodge } from './site.js';
export const EVER = 1e12;

export class Plan {
  constructor(meta) {
    Object.assign(this, { meta, mesh: new Mesh(1 << 16), els: [], phases: [], byId: {}, cur: null, open: null, pits: [], places: [], hauls: [], cranes: [], dyns: [], factor: 1 });
    this.scale = 1; this.workers = meta.crew;
  }
  // from: [[工程ID, 進捗割合, ずらす日数], ...] を満たしてから開始。省略時は直前の工程の完了後。
  phase(id, name, note, days, o = {}) {
    if (this.byId[id]) throw Error('duplicate phase ' + id);
    const prev = this.phases.at(-1);
    const ph = { id, name, note, days, from: o.from || (prev ? [[prev.id, 1, 0]] : []), par: o.par || 6, crew: o.crew ?? 1, fixed: !!o.fixed, at: o.at, ramp: o.ramp,  tasks: [], idx: this.phases.length };
    this.phases.push(ph); this.byId[id] = ph; this.cur = ph; return ph;
  }
  in(id) { this.cur = this.byId[id]; return this; }
  existing() { this.cur = null; return this; }
  // 複数の形状をひとつの部材として扱う。
  group(o, fn) {
    if (this.open) { fn(); return this.open; }
    if (o.ph && !this.byId[o.ph]) throw Error('undefined phase ' + o.ph);
    const m = this.mesh, el = this.open = { ph: o.ph ? this.byId[o.ph] : this.cur, rm: o.rm, k: o.k, rk: o.rk, w: o.w ?? 1, walk: o.walk, block: o.block !== false, anchor: o.anchor, v0: m.nv, i0: m.ni, stand: o.stand, tag: o.tag, id: this.els.length, soil: o.soil };
    m.drop = o.drop ?? -1; fn();
    el.v1 = m.nv; el.i1 = m.ni; this.open = null;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = el.v0; i < el.v1; i++) for (let j = 0; j < 3; j++) { const v = m.pos[i * 3 + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; }
    el.lo = lo; el.hi = hi;
    // drop > 0: 吊り降ろし / 0: 下から立ち上がる (打設・盛土)
    const drop = o.drop ?? clamp((hi[1] - lo[1]) * .8, .4, 3);
    for (let i = el.v0; i < el.v1; i++) { m.aux[i * 2] = drop; m.aux[i * 2 + 1] = lo[1]; }
    if (el.walk === undefined) el.walk = Math.min(hi[0] - lo[0], hi[2] - lo[2]) > .34;
    this.els.push(el); return el;
  }
  tint(o, m) {
    const base = rgb(o.c || MAT[m][1]), j = o.jit ?? .07, n = this.els.length, f = 1 + (rand(n, 3) - .5) * 2 * j;
    return base.map(v => clamp(Math.round(v * f), 0, 255));
  }
  hex(m, pts, o = {}) { return this.group(o, () => this.mesh.hex(pts, this.tint(o, m), MAT[m][0], o.axis)); }
  box(m, c, s, o = {}) {
    const ax = o.axis || (m === 'wood' ? (s[0] >= s[1] && s[0] >= s[2] ? [Math.cos(o.ry || 0), 0, -Math.sin(o.ry || 0)] : s[1] >= s[2] ? [0, 1, 0] : [Math.sin(o.ry || 0), 0, Math.cos(o.ry || 0)]) : null);
    return this.hex(m, boxPts(c, s, o.ry), { ...o, axis: ax });
  }
  beam(m, a, b, w, h, o = {}) { if (typeof h === 'object') { o = h; h = w; } return this.hex(m, beamPts(a, b, w, h), { ...o, axis: norm(sub(b, a)) }); }
  cyl(m, a, b, r0, r1, o = {}) { if (typeof r1 === 'object') { o = r1; r1 = r0; } return this.group(o, () => this.mesh.cyl(a, b, r0, r1, this.tint(o, m), MAT[m][0], o.n)); }
  prism(m, pts, d, o = {}) { return this.group(o, () => this.mesh.prism(pts, d, this.tint(o, m), MAT[m][0], o.axis)); }

  // アーチ。c: 起拱線中心, u: スパン方向, d: 奥行きベクトル。迫石は両端から要石へ進む。
  arch(m, { c, u, d, span, t, n = 9, pointed = 0, top, fill }, o = {}) {
    const r = span / 2, R = r * (1 + pointed), off = R - r, amax = pointed ? Math.acos(off / R) : Math.PI / 2;
    const pt = (s, ex) => { const side = s < 0 ? -1 : 1, a = (1 - Math.abs(s)) * amax; const q = R + ex; let x = q * Math.cos(a) - off, y = q * Math.sin(a); if (x < 0) x = 0; return add(add(c, mul(u, side * x)), [0, y, 0]); };
    const order = [...Array(n).keys()].sort((a, b) => Math.abs(b - (n - 1) / 2) - Math.abs(a - (n - 1) / 2)), k = o.k;
    order.forEach((i, j) => {
      const s0 = -1 + 2 * i / n, s1 = -1 + 2 * (i + 1) / n, back = add(c, mul(d, -.5));
      const sh = p => add(p, mul(d, -.5));
      const a = sh(pt(s0, 0)), b = sh(pt(s1, 0)), e = sh(pt(s1, t)), f = sh(pt(s0, t));
      const oo = { ...o, k: k === undefined ? undefined : k + j * 1e-3 };
      // 尖頭の要石は左右にまたがる
      if (s0 < -1e-6 && s1 > 1e-6) this.prism(m, [a, sh(pt(0, 0)), b, e, sh(pt(0, t)), f].filter((_, q) => pointed || (q !== 1 && q !== 4)), d, oo);
      else this.prism(m, [a, b, e, f], d, oo);
      if (top !== undefined) {
        const lo1 = f, lo2 = e, hi2 = [e[0], top, e[2]], hi1 = [f[0], top, f[2]];
        if (top > Math.min(lo1[1], lo2[1]) + .02) this.prism(fill || m, [lo1, lo2, hi2, hi1], d, { ...oo, k: k === undefined ? undefined : k + .02 + j * 1e-3 });
      }
    });
  }
  // アーチ用の木製仮枠 (支保工つき)
  centring({ c, u, d, span, pointed = 0, foot }, o = {}) {
    const r = span / 2 - .04, R = r * (1 + pointed), off = R - r, amax = pointed ? Math.acos(off / R) : Math.PI / 2, pts = [];
    for (let i = 0; i <= 10; i++) { const s = -1 + i / 5, a = (1 - Math.abs(s)) * amax, x = Math.max(0, R * Math.cos(a) - off) * Math.sign(s); pts.push(add(add(c, mul(u, x)), [0, R * Math.sin(a) - .02, 0])); }
    return this.group({ c: '#b48a58', ...o, walk: false }, () => {
      for (const f of [-.42, .3]) this.prism('wood', pts.map(p => add(p, mul(d, f))), mul(d, .12), o);
      for (let i = 0; i < 10; i++) { const a = add(lerp(pts[i], pts[i + 1], .5), mul(d, -.48)); this.beam('wood', a, add(a, mul(d, .96)), .1, .06, o); }
      if (foot !== undefined) for (const x of [-r * .86, r * .86]) for (const f of [-.36, .36]) { const a = add(add(c, mul(u, x)), mul(d, f)); this.beam('wood', [a[0], foot, a[2]], [a[0], c[1] + .12, a[2]], .14, o); }
    });
  }
  // 外部足場。a→b の壁面に沿い、法線 out 側へ建てる。k には高さを入れ、躯体と同じ工程内で先行させる。
  scaffold(a, b, out, y0, y1, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), bay = o.bay || 2.2, nb = Math.max(1, Math.round(L / bay)), lift = o.lift || 1.9, w = o.width || 1, gap = o.gap ?? .25, nl = Math.max(1, Math.round((y1 - y0) / lift)), st = o.steel;
    const P = (i, q) => [a[0] + (b[0] - a[0]) * i / nb + out[0] * q, a[1] + (b[1] - a[1]) * i / nb + out[1] * q], r = o.r || (st ? .05 : .06), mm = st ? 'metal' : 'wood', c = st ? '#9aa1a3' : '#a98a5e';
    for (let l = 0; l < nl; l++) for (let i = 0; i < nb; i++) {
      const y = y0 + l * lift, yt = y + lift, p = [P(i, gap), P(i + 1, gap), P(i + 1, gap + w), P(i, gap + w)], v = (q, h) => [q[0], h, q[1]];
      this.group({ rm: o.rm, k: o.kf ? o.kf(y) : o.k0 !== undefined ? o.k0 + l : undefined, w: o.w ?? .25, walk: true, drop: .6, tag: 'scaffold', block: false, ph: o.ph, anchor: o.anchor }, () => {
        const oo = { c, n: 5 };
        for (const q of i === nb - 1 ? p : [p[0], p[3]]) this.beam(mm, v(q, y), v(q, yt + .02), r * 1.7, oo);
        this.beam(mm, v(p[2], yt - .08), v(p[3], yt - .08), r * 1.5, oo); this.beam(mm, v(p[0], yt - .08), v(p[1], yt - .08), r * 1.5, oo);
        this.beam(mm, v(p[0], yt - .12), v(p[3], yt - .12), r * 1.5, oo);
        this.beam(mm, v(p[3], yt + .9), v(p[2], yt + .9), r * 1.2, oo);
        if ((i + l) % 2) this.beam(mm, v(p[3], y), v(p[2], yt), r * 1.2, oo);
        this.hex(st ? 'metal' : 'wood', [...p.map(q => v(q, yt - .05)), ...p.map(q => v(q, yt))], { c: st ? '#8c9494' : '#bda070', axis: norm([b[0] - a[0], 0, b[1] - a[1]]) });
        if (st && o.sheet) this.hex('cloth', [v(p[3], y), v(p[2], y), v(add3(p[2], out, .03), y), v(add3(p[3], out, .03), y), v(p[3], yt), v(p[2], yt), v(add3(p[2], out, .03), yt), v(add3(p[3], out, .03), yt)], { c: '#aebfc4' });
      });
    }
  }
  // 掘削。地盤に穴を定義し、その中の土を工程 id で上から取り除く。
  pit(x0, x1, z0, z1, depth, id, o = {}) {
    const keep = this.cur; this.cur = null; this.pits.push([x0, x1, z0, z1]);
    const nx = o.nx || Math.max(1, Math.round((x1 - x0) / (o.cell || 2))), nz = o.nz || Math.max(1, Math.round((z1 - z0) / (o.cell || 2))), ny = o.ny || Math.max(1, Math.round(depth / 1.5)), t = .3, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0, y = -depth;
    this.box('soil', [cx, y - t / 2, cz], [sx + 2 * t, t, sz + 2 * t], { c: '#7d6143', anchor: true });
    for (const [c, s] of [[[x0 - t / 2, y / 2 - .01, cz], [t, depth, sz]], [[x1 + t / 2, y / 2 - .01, cz], [t, depth, sz]], [[cx, y / 2 - .01, z0 - t / 2], [sx, depth, t]], [[cx, y / 2 - .01, z1 + t / 2], [sx, depth, t]]]) this.box('soil', c, s, { c: '#806547', anchor: true, walk: false });
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let q = 0; q < nz; q++)
      this.box('soil', [x0 + sx * (i + .5) / nx, y * (j + .5) / ny, z0 + sz * (q + .5) / nz], [sx / nx, depth / ny, sz / nz], { rm: id, rk: j + (o.rk || 0), anchor: true, soil: true, jit: .03, c: j ? '#85694a' : '#94795a' });
    this.cur = keep;
  }
  place(name, x, z, kind = 'yard') { this.places.push({ name, x, z, kind }); return this; }

  schedule(scale = this.scale) {
    this.scale = scale;
    for (const p of this.phases) {
      p.dur = p.days * (p.fixed ? 1 : scale);
      p.t0 = 0;
      for (const [id, f, lag] of p.from) { const q = this.byId[id]; if (!q || q.t1 === undefined && q.idx >= p.idx) throw Error(`${p.id}: bad dependency ${id}`); p.t0 = Math.max(p.t0, q.t0 + q.dur * f + (lag || 0) * (p.fixed ? 1 : scale)); }
      p.t1 = p.t0 + p.dur; p.tasks = [];
    }
    this.total = Math.max(...this.phases.map(p => p.t1));
    const addT = new Map(), rmT = new Map(), push = (m, k, v) => m.has(k) ? m.get(k).push(v) : m.set(k, [v]);
    for (const e of this.els) {
      e.t0 = -EVER; e.t1 = -EVER + 1; e.tr = EVER;
      if (e.ph) push(addT, e.ph, e);
      if (e.rm) { const q = this.byId[e.rm]; if (!q) throw Error('bad removal phase ' + e.rm); push(rmT, q, e); }
    }
    const min = this.total * .0035;
    const spread = (list, p, key, set) => {
      let k = -1e9; const tagged = list.map((e, i) => { const v = key(e); if (v !== undefined) k = v; return [k, i, e]; });
      tagged.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const W = tagged.reduce((s, q) => s + q[2].w, 0); let acc = 0;
      for (const q of tagged) { const w = q[2].w; set(q[2], p.t0 + p.dur * acc / W, p.dur * w / W); acc += w; }
    };
    for (const [p, l] of addT) spread(l, p, e => e.k, (e, t, s) => { const d = Math.min(Math.max(s * p.par, min), Math.max(p.t1 - t, s)); e.t0 = t; e.t1 = t + d; p.tasks.push(e); });
    for (const [p, l] of rmT) spread(l, p, e => e.rk ?? -e.hi[1], (e, t, s) => { e.tr = t + s; (p.rms ||= []).push(e); });
    for (const p of this.phases) { p.rms = rmT.has(p) ? rmT.get(p).slice().sort((a, b) => a.tr - b.tr) : []; if (!p.tasks.length) p.tasks = []; }
    assign(this);
    return this;
  }
  finish() { lodge(this); this.schedule(); return this; }
  done(t) { return bisect(this.events, t); }
  active(t) { return this.phases.filter(p => t >= p.t0 && t < p.t1); }
  at(ref) { const p = this.byId[ref[0]]; return p.t0 + p.dur * (ref[1] || 0); }

  // --- 立ち位置の検索。人は必ず床・足場・地面の上に立つ ---
  buildGrid() {
    const R = this.meta.size * 1.5, n = 64; this.gs = 2 * R / n; this.gn = n; this.gr = R; this.grid = new Map();
    for (const e of this.els) {
      const a = [0, 2].map(j => clamp(Math.floor((e.lo[j] + R) / this.gs), 0, n - 1)), b = [0, 2].map(j => clamp(Math.floor((e.hi[j] + R) / this.gs), 0, n - 1));
      for (let i = a[0]; i <= b[0]; i++) for (let q = a[1]; q <= b[1]; q++) { const k = i * n + q; (this.grid.get(k) || this.grid.set(k, []).get(k)).push(e); }
    }
  }
  near(e, fn) {
    const n = this.gn, g = (v) => clamp(Math.floor((v + this.gr) / this.gs), 0, n - 1);
    for (let i = g(e.lo[0]); i <= g(e.hi[0]); i++) for (let q = g(e.lo[2]); q <= g(e.hi[2]); q++) for (const f of this.grid.get(i * n + q) || []) fn(f);
  }
  support(x, z, ymax, t) {
    const i = Math.floor((x + this.gr) / this.gs), q = Math.floor((z + this.gr) / this.gs), l = this.grid.get(i * this.gn + q) || [];
    let y = this.inPit(x, z) ? -EVER : 0; if (y > ymax) y = -EVER;
    const here = [];
    for (const e of l) if (x > e.lo[0] && x < e.hi[0] && z > e.lo[2] && z < e.hi[2] && t >= e.t0 && t < e.tr) { here.push(e); if (e.walk && t >= e.t1 && e.hi[1] <= ymax && e.hi[1] > y) y = e.hi[1]; }
    for (const e of here) if (e.block && e.lo[1] < y + 1.5 && e.hi[1] > y + .4) return -EVER;
    return y;
  }
  // 鉛直線 (x, z) が部材の面を横切る高さ。偶数番目が下面、奇数番目が上面。
  hits(e, x, z) { x += 1.37e-4; z += 2.71e-4; // 稜線ちょうどを避ける
    const { idx, pos } = this.mesh, out = [];
    for (let i = e.i0; i < e.i1; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ax = pos[a] - x, az = pos[a + 2] - z, bx = pos[b] - x, bz = pos[b + 2] - z, cx = pos[c] - x, cz = pos[c + 2] - z, u = bx * cz - bz * cx, v = cx * az - cz * ax, w = ax * bz - az * bx, s = u + v + w;
      if (Math.abs(s) > 1e-9 && (u >= 0 && v >= 0 && w >= 0 || u <= 0 && v <= 0 && w <= 0)) out.push((u * pos[a + 1] + v * pos[b + 1] + w * pos[c + 1]) / s);
    }
    return out.length > 1 ? out.sort((p, q) => p - q) : out;
  }
  column(x, z) { return this.grid.get(Math.floor((x + this.gr) / this.gs) * this.gn + Math.floor((z + this.gr) / this.gs)) || []; }
  // (x, z) の y0〜y1 を塞いでいる部材の天端。なければ null。
  solid(x, z, y0, y1, t, skip) {
    let top = null;
    for (const e of this.column(x, z)) if (e.block && e !== skip && x > e.lo[0] && x < e.hi[0] && z > e.lo[2] && z < e.hi[2] && e.lo[1] < y1 && e.hi[1] > y0 && (top === null || e.hi[1] > top) && t >= e.t1 && t < e.tr) { const h = this.hits(e, x, z); for (let i = 1; i < h.length; i += 2) if (h[i - 1] < y1 && h[i] > y0) { top = Math.max(top ?? -1e9, h[i]); } }
    return top;
  }
  // 屋根・壁の天端・ヴォールトなど、床ではないが立てる面
  perch(x, z, y0, y1, t, skip) {
    let y = -EVER;
    for (const e of this.column(x, z)) if (e !== skip && e.block && x > e.lo[0] && x < e.hi[0] && z > e.lo[2] && z < e.hi[2] && e.hi[1] > y && e.lo[1] < y1 && t >= e.t1 && t < e.tr && Math.min(e.hi[0] - e.lo[0], e.hi[2] - e.lo[2]) > .25) for (const h of this.hits(e, x, z)) if (h > y && h <= y1 && h >= y0) y = h;
    return y > -900 && this.solid(x, z, y + .5, y + 1.5, t) === null ? y : -EVER;
  }
  inPit(x, z) { if (this.ring && (x / this.ring[0]) ** 2 + (z / this.ring[1]) ** 2 < 1) return true; return this.pits.some(p => x > p[0] && x < p[1] && z > p[2] && z < p[3]); }
}
const add3 = (p, o, s) => [p[0] + o[0] * s, p[1] + o[1] * s];
export function bisect(a, t) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; a[m] <= t ? lo = m + 1 : hi = m; } return lo; }
