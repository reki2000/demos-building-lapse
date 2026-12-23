// 作業員・運搬・揚重機。crew.js の割付に従い、時刻だけから全員の位置を決める。
import { MAT, rgb, rand, beamPts, boxPts, add, sub, mul, norm, clamp, mix } from './geom.js';
import { around, walkway, meander, haulFor, WALK, WIND } from './crew.js';
import { lanes } from './site.js';
const COATS = { old: ['#8a6a4a', '#6d7a5a', '#94553f', '#5f7384', '#a58a5c', '#7b6a78', '#b9a37a'], egypt: ['#b98458', '#a87448', '#e4dbc4', '#c08a5c'], jp: ['#34506e', '#4b5f52', '#6e5a44', '#2f3f5a', '#8a8066'], iron: ['#4a5560', '#6b5a48', '#3d4a5c', '#7a6a55', '#8a8478'], modern: ['#e0702a', '#cfd64a', '#3f6fa8', '#e8e6dc', '#e0702a'] };
const SACK = ['#8a6842', '#d9d0b8', '#a5794a', '#b9ab8c'];
const HATS = { old: .62, egypt: .12, jp: .72, iron: .3, modern: .97 };

// 扱う材料に合った手道具。番号は gl.js の手道具と同じ
const TOOL = { soil: [2, 2], concrete: [2, 3], sand: [2, 2], plaster: [3, 3], ashlar: [3, 1], marble: [1, 3], mega: [1, 1], rubble: [1, 3], ishigaki: [1, 1], brick: [3, 1], wood: [1, 4], steel: [5, 5], metal: [5, 5], glass: [3, 5], tile: [1, 3] }, NAME = new Map(Object.keys(MAT).map(k => [MAT[k][0], k]));
const toolFor = (e, k, style) => { const l = TOOL[NAME.get(e.mat)] || [1, 1], v = l[k % 2]; return v === 5 && style !== 'modern' ? 1 : v; };
const MAX = 2600, smooth = f => { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); };
const CHORE = 4 * 86400; // 合間の小荷を続ける長さ
const last = (l, t, k) => { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; l[m][k] <= t ? lo = m + 1 : hi = m; } return lo - 1; };

export class Actors {
  constructor(plan) { this.plan = plan; this.style = plan.meta.era; this.data = new Float32Array(12 * MAX); this.np = 0; this.clock = 0; this.after = 0; this.where = []; this.count = {}; this.kept = []; }
  get n() { return this.plan.workers; }
  person(x, y, z, heading, phase, pose, seed, tool = 0, s = 1) {
    if (this.np >= MAX) return; const d = this.data, i = this.np++ * 12, c = rgb(COATS[this.style][Math.floor(rand(seed, 5) * COATS[this.style].length)]);
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = s; d[i + 4] = heading; d[i + 5] = phase; d[i + 6] = pose; d[i + 7] = pose === 0 ? tool : 0; d[i + 8] = c[0] / 255; d[i + 9] = c[1] / 255; d[i + 10] = c[2] / 255; d[i + 11] = HATS[this.style] * (.85 + rand(seed, 9) * .2);
  }
  // 部材 e の脇で作業できる足元。床・足場・地面を優先し、なければ仮設の足場板に立つ。
  spot(e, t, seed) {
    const hx = (e.hi[0] - e.lo[0]) / 2, hz = (e.hi[2] - e.lo[2]) / 2, [cx, , cz] = e.c;
    for (let k = 0; k < 10; k++) {
      const a = rand(seed, k) * 6.283, o = k < 6 ? .5 + rand(seed, k + 20) * .7 : -.2 - rand(seed, k + 20) * .8; let x = Math.cos(a) * (hx + o) * 1.4, z = Math.sin(a) * (hz + o) * 1.4;
      x = clamp(x, -hx - Math.abs(o), hx + Math.abs(o)) + cx; z = clamp(z, -hz - Math.abs(o), hz + Math.abs(o)) + cz; const y = this.plan.support(x, z, e.hi[1] + .35, t);
      if (y > -900 && y >= e.lo[1] - 2.6) return [x, y, z, Math.atan2(cx - x, cz - z)];
    }
    // 床や足場がなければ、できあがった屋根・壁の天端・型枠の上に立つ
    if (e.lo[1] > .4) for (let k = 0; k < 14; k++) { const a = rand(seed, k + 40) * 6.283, o = k < 7 ? .45 : 1, x = clamp(Math.cos(a) * (hx + o) * 1.4, -hx - o, hx + o) + cx, z = clamp(Math.sin(a) * (hz + o) * 1.4, -hz - o, hz + o) + cz, y = this.plan.perch(x, z, e.lo[1] - 2, e.hi[1] + .3, t, e); if (y > -900) return [x, y, z, Math.atan2(cx - x, cz - z)]; }
    const F = this.plan.foot, mx = (F[0] + F[1]) / 2, mz = (F[2] + F[3]) / 2, ax = Math.abs(cx - mx) / (F[1] - F[0]) > Math.abs(cz - mz) / (F[3] - F[2]), sg = (ax ? cx - mx : cz - mz) < 0 ? -1 : 1, off = (rand(seed, 3) - .5) * 1.2;
    const x = ax ? cx + sg * (hx + .6) : cx + off, z = ax ? cz + off : cz + sg * (hz + .6); return [x, e.lo[1] > .4 ? e.lo[1] - .1 : 0, z, Math.atan2(cx - x, cz - z), 1];
  }
  // 運搬路を作る。seg の kind: 0 地面 1 はしご 2 仮設通路 3 斜路
  route(tr) {
    if (tr.pts) return tr; this.kept.push(tr); if (this.kept.length > 6000) for (const o of this.kept.splice(0, 2000)) o.pts = o.alt = null; // 古い経路は捨て、要るときに作り直す
    // 荷車・そり・斜路と、現代の安全通路は決まった道。ほかは行きと帰りで別の道筋を歩く
    this.lay(tr, tr.seed); if (tr.free = this.style !== 'modern' && tr.kind === 'carry') this.lay(tr.alt = Object.create(tr), tr.seed + 5003); return tr;
  }
  lay(tr, seed) {
    const p = this.plan, loose = this.style !== 'modern' && tr.kind === 'carry', roam = () => { if (!loose) return; const n = meander(p, pts, seed); pts.splice(0, pts.length, ...n); kinds.length = 0; }; const t = tr.add === false ? tr.T[2] : Math.max(0, tr.T[2] - .01), e = tr.e, pts = tr.far.map(q => q.slice()), kinds = []; pts[0] = this.pile(tr, seed); const go = (q, k = 0) => { const a = pts.at(-1); if (Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]) > .05) { while (kinds.length < pts.length - 1) kinds.push(0); pts.push(q); kinds.push(k); } };
    if (!Object.hasOwn(tr, 'alt') || !tr.st) tr.st = []; tr.stop = 1e9; tr.foot = 0;
    if (tr.k) { const g = [tr.goal[0], tr.k.yy || 0, tr.goal[2]], w = this.toYard(tr.k, g, t, e), F = w[0][0]; for (const q of around(p.foot, pts.at(-1), F)) go(q); go(F); roam(); const f = w.findIndex(q => q[1]); for (let i = 1; i < w.length; i++) { if (i === f) tr.foot = pts.length - 1; go(w[i][0], w[i][1]); } }
    else {
      const s = tr.st[0] = this.spot(e, t, tr.seed), S = s.slice(0, 3); if (s[4]) S[3] = 1;
      if (tr.up) { go(tr.up[0]); roam(); for (const q of tr.up) go(q); const y = tr.up.at(-1)[1]; if (S[1] < y - .5) go([S[0], y, S[2]]); go(S); }
      else if (Math.abs(s[1]) < 1.1 || p.meta.slope) {
        if (p.meta.slope) { for (const q of around(p.foot, pts.at(-1), S)) go(q); if (S[1] > 1.2) { const i = Math.abs(S[0]) > Math.abs(S[2]) ? 0 : 2, m = S.slice(); m[i] = Math.sign(S[i]) * Math.max(Math.abs(S[i]), p.face(S[1]) + 2.2); go(m); } go(S, 0); if (Math.abs(S[1]) < .1) roam(); }
        else { const w = tr.way ||= this.enter(S, t, e), F = w[0]?.[0] || S; for (const q of around(p.foot, pts.at(-1), F)) go(q); go(F); roam(); const f = w.findIndex(q => q[1]); for (let i = 1; i < w.length; i++) { if (i === f) tr.foot = pts.length - 1; go(w[i][0], w[i][1]); } go(S); }
      }
      else {
        const w = tr.way ||= this.ascend(S, t, e, tr.kind === 'sledge'), F = w[0][0];
        const g = this.indoors(F) ? tr.lead ||= this.enter(F, t, e) : null; for (const q of around(p.foot, pts.at(-1), g ? g[0][0] : F)) go(q); if (!g) { go(F); roam(); } else { go(g[0][0]); roam(); for (const q of g) go(q[0], q[1]); go(F); } tr.foot = pts.length - 1;
        for (let i = 1; i < w.length; i++) go(w[i][0], w[i][1]);
      }
    }
    while (kinds.length < pts.length - 1) kinds.push(0);
    tr.cum = [0]; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; tr.cum.push(tr.cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * (kinds[i - 1] === 1 ? p.vert : 1)); }
    tr.L = tr.cum.at(-1); if (tr.foot) tr.stop = tr.cum[tr.foot]; tr.kinds = kinds; tr.pts = pts; return tr;
  }
  // 揚重機の荷受け場までの道。高い所にあれば桟橋 (斜路) で上がる。
  toYard(k, g, t, e) { const id = Math.floor(t / 2592000); if (k.way?.id !== id) k.way = { id, w: k.path ? [...k.path.map(q => [q, 0]), [g, 0]] : k.yy ? this.ascend(g, t, e, true) : this.enter(g, t, e) }; return k.way.w; }
  indoors([x, , z]) { const F = this.plan.foot; return x > F[0] + .01 && x < F[1] - .01 && z > F[2] + .01 && z < F[3] - .01; }
  // a→b を歩くとき体が壁や柱に当たる長さと、その最も高い天端
  bump(a, b, t, skip) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(L / .4); let len = 0, top = -1e9, i0 = -1, i1 = -1; for (let i = 1; i < n; i++) { const f = i / n, y = mix(a[1], b[1], f), h = this.plan.solid(mix(a[0], b[0], f), mix(a[2], b[2], f), y + .55, y + 1.5, t, skip); if (h !== null) { len += L / n; if (h > top) top = h; if (i0 < 0) i0 = f; i1 = f; } } return { len, top, i0, i1, L }; }
  // a から b へ高さ H で渡るとき、なお当たるものがあれば、その上まで上げる
  over(a, b, H, t, skip) { for (let i = 0; i < 6; i++) { const h = this.bump([a[0], H, a[2]], [b[0], H, b[2]], t, skip); if (h.len < .05) break; H = h.top + .05; } return H; }
  // はしごを y0 から y1 まで掛けられる所を、足元 q から向き (dx, dz) へ探す
  shaft(x, z, dx, dz, y0, y1, t, skip) { for (let d = 0; d < 14; d += .5) { const a = x + dx * d, b = z + dz * d; if (this.plan.solid(a, b, y0 + .5, y1 + 1.2, t, skip) === null && this.plan.support(a, b, y0 + .8, t) > y0 - .8) return [a, b]; } return [x, z]; }
  // 外周から現場の中の地面 S までの道。[[点, 種類], ...] 戸口や壁の切れ目を通り、囲まれていればはしごで壁を越える。
  enter(S, t, skip) {
    const p = this.plan, F = p.foot; if (!this.indoors(S)) return [[S.slice(), 0]]; let best;
    for (let k = 0; k < 12; k++) { const a = k * .5236 + .0001, dx = Math.cos(a), dz = Math.sin(a), d = Math.min(dx > 0 ? (F[1] - S[0]) / dx : (F[0] - S[0]) / dx, dz > 0 ? (F[3] - S[2]) / dz : (F[2] - S[2]) / dz), q = [S[0] + dx * d, 0, S[2] + dz * d], b = this.bump(q, S, t, skip), c = d + b.len * 40; if (!best || c < best.c) best = { c, q, b }; }
    if (best.b.len < .3) return [[best.q, 0], [S.slice(), 0]];
    const g = this.maze(S, t, skip); if (g) return g;
    const { q, b } = best, H = this.over(q, S, Math.max(b.top, S[1]) + .05, t, skip), P = (f, y) => [mix(q[0], S[0], f), y, mix(q[2], S[2], f)], u = Math.max(0, b.i0 - .8 / b.L), v = Math.min(1, b.i1 + .8 / b.L), y0 = mix(q[1], S[1], u), y1 = mix(q[1], S[1], v);
    const L = b.L || 1, ux = (S[0] - q[0]) / L, uz = (S[2] - q[2]) / L, A = P(u, y0), B = P(v, y1), a = this.shaft(A[0], A[2], -ux, -uz, y0, H, t, skip), c = this.shaft(B[0], B[2], ux, uz, y1, H, t, skip);
    return [[q, 0], [[a[0], y0, a[1]], 0], [[a[0], H, a[1]], 1], [[c[0], H, c[1]], 2], [[c[0], y1, c[1]], 1], [S.slice(), 0]];
  }
  // 地面の上の抜け道を幅優先で探す
  maze(S, t, skip) {
    const p = this.plan, F = p.foot, c = clamp(Math.max(F[1] - F[0], F[3] - F[2]) / 70, .8, 1.6), n = Math.ceil((F[1] - F[0]) / c) + 1, m = Math.ceil((F[3] - F[2]) / c) + 1, at = i => [F[0] + (i % n) * c, 0, F[2] + Math.floor(i / n) * c], s = clamp(Math.round((S[0] - F[0]) / c), 0, n - 1) + clamp(Math.round((S[2] - F[2]) / c), 0, m - 1) * n, from = new Map([[s, -1]]), q = [s];
    for (let h = 0; h < q.length && h < 1600; h++) {
      const i = q[h], x = i % n, z = Math.floor(i / n);
      if (!x || !z || x === n - 1 || z === m - 1) { const l = [at(i)]; for (let j = from.get(i); j >= 0; j = from.get(j)) l.push(at(j)); l[l.length - 1] = S.slice(); const out = [l[0]]; for (let a = 0; a < l.length - 1;) { let b = Math.min(l.length - 1, a + 14); while (b > a + 1 && this.bump(l[a], l[b], t, skip).len > .01) b--; out.push(l[b]); a = b; } return out.map(v => [v, 0]); }
      for (const [j, ok] of [[i + 1, x < n - 1], [i - 1, x > 0], [i + n, z < m - 1], [i - n, z > 0]]) if (ok && !from.has(j)) { const v = at(j); from.set(j, i); if (p.solid(v[0], v[2], .55, 1.5, t, skip) === null && !p.inPit(v[0], v[2])) q.push(j); }
    }
    return null;
  }
  // 高所 S へ上がる道。床や屋根を貫かず、下まで空いている所にはしごを掛ける。
  ascend(S, t, skip, sled) {
    const p = this.plan, F = p.foot; let best;
    for (let k = 0; k < 16; k++) {
      if (k === 8 && best && best.len < .3) break; const a = (k % 8) * .7854 + (k > 7 ? .3927 : 0), dx = Math.cos(a), dz = Math.sin(a); let len = 0, top = -1e9;
      for (let d = .6; d < (best ? best.c : 140); d += .5) {
        const x = S[0] + dx * d, z = S[2] + dz * d, h = p.solid(x, z, S[1] + .55, S[1] + 1.5, t, skip); if (h !== null) { len += .5; if (h > top) top = h; continue; } if (d + len * 30 > (best ? best.c : 1e9)) break;
        const y = p.support(x, z, 1, t); if (y < -.1 || p.solid(x, z, y + .5, S[1] + 1.2, t, skip) !== null) continue; const inn = this.indoors([x, 0, z]), c = d + len * 30 + (inn ? 3 : 0); if (!best || c < best.c) best = { c, len, top, x, z, y, dx, dz, d }; break;
      }
    }
    best ||= { x: F[1] + .5, y: 0, z: S[2], dx: 1, dz: 0, d: 0, len: 0 }; const E0 = [best.x, 0, best.z]; let H = best.len > .3 ? this.over(E0, S, Math.max(best.top + .05, S[1]), t, skip) : S[1];
    if (H > S[1] + .3) { if (!sled && p.solid(S[0], S[2], S[1] + 1.9, H + .3, t, skip) !== null) H = S[1]; // 屋根の下へは窓や戸口から入る
      else { const q = this.shaft(best.x, best.z, best.dx, best.dz, Math.max(0, best.y), H, t, skip); best.x = q[0]; best.z = q[1]; } }
    const run = sled ? H * 1.6 : 0, B = [best.x + best.dx * run, Math.max(0, best.y), best.z + best.dz * run]; if (run) return [[B, 0], [[best.x, H, best.z], 3], [S.slice(0, 3), 2]];
    const hung = H > S[1] + .3 || S[3] || best.d > 1.5 && p.support((S[0] + B[0]) / 2, (S[2] + B[2]) / 2, S[1] + .4, t) < S[1] - .6, w = [[B, 0], [[B[0], H, B[2]], 1]];
    if (H > S[1] + .3) w.push([[S[0], H, S[2]], 2], [S.slice(0, 3), 1]); else w.push([S.slice(0, 3), hung ? 2 : 0]); return w;
  }
  // 積み下ろしの場所。同じ置き場でも一点に集まらない。
  pile(tr, seed) { const q = tr.far[0]; if (tr.kind !== 'carry') return q.slice(); const a = rand(seed, 61) * 6.283, r = (this.style === 'modern' ? .9 : .6) + rand(seed, 62) * (this.style === 'modern' ? 1.2 : 2.8); return [q[0] + Math.cos(a) * r, q[1], q[2] + Math.sin(a) * r]; }
  // 往路と復路は左側通行で分かれる
  at(tr, s, dir = 0) {
    const { pts, cum } = tr; s = clamp(s, 0, tr.L); let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; const a = pts[i - 1], b = pts[i] || a, f = clamp((s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), 0, 1); let j = i; while (tr.kinds[j - 1] === 1 && j < pts.length - 1) j++; const h0 = pts[j - 1], h1 = pts[j] || b, h = this.turn(tr, i, Math.atan2(h1[0] - h0[0], h1[2] - h0[2]), s - cum[i - 1], cum[i] - s), lane = tr.kinds[i - 1] ? 0 : dir * (tr.kind === 'sledge' ? 2.6 : tr.kind === 'cart' ? 1.3 : .55) * clamp(Math.min(s, Math.min(tr.L, tr.stop) - s) / 4, 0, 1);
    return [mix(a[0], b[0], f) + Math.cos(h) * lane, mix(a[1], b[1], f), mix(a[2], b[2], f) - Math.sin(h) * lane, h, tr.kinds[i - 1] || 0];
  }
  // 曲がり角では向きを少しずつ変える
  turn(tr, i, h, a, b) {
    const { pts, kinds } = tr, w = Math.min(2.5, (a + b) / 2), j = b < w && kinds[i] !== 1 ? i + 1 : a < w && kinds[i - 2] !== 1 ? i - 1 : 0; if (j < 1 || j >= pts.length || kinds[i - 1] === 1) return h;
    const p = pts[j - 1], q = pts[j], g = Math.atan2(q[0] - p[0], q[2] - p[2]) - h; return h + Math.atan2(Math.sin(g), Math.cos(g)) * .5 * (1 - Math.min(a, b) / w);
  }
  // 荷の寸法 [幅, 高さ, 長さ]
  load(tr) { if (tr.ld) return tr.ld; const e = tr.e, d = e.size.slice().sort((a, b) => b - a), one = tr.m === 1; return tr.ld = e.long ? [clamp(d[2], .07, .32), clamp(d[2], .07, .32), clamp(d[0], 1, one ? 3.4 : 7)] : one ? [clamp(d[0], .2, .5), clamp(d[2], .12, .32), clamp(d[1], .2, .4)] : tr.m === 2 ? [clamp(d[1], .2, .6), clamp(d[2], .15, .5), clamp(d[0], .4, 1.1)] : [clamp(d[1], .3, .9), clamp(d[2], .3, .7), clamp(d[0], .5, 1.4)]; }
  idle(w, a) { const r = 3.4 + rand(w.id, 1) * Math.max(3, Math.sqrt(this.n) * .7), g = rand(w.id, 2) * 6.283; return [a[0] + Math.cos(g) * r, 0, a[2] + Math.sin(g) * r, rand(w.id, 4) * 6.283]; }
  put(w, x, y, z, h, ph, pose, state, tr, tool) { this.person(x, y, z, h, ph, pose, w.id, tool); this.where[w.id] = { x, y, z, h, state, tr }; this.count[state]++; }
  // 手の空いた人は置き場の脇で待ち、次の出番に合わせて戻る。[x, y, z, 向き, 姿勢, 状態]
  loiter(w, job, next, t) {
    if (w.setter) { const s = job && this.setAt(job); if (!s) return null; const y = this.plan.support(s[0], s[2], s[1] + .5, t); return y > -900 && y > s[1] - 3 ? [s[0], y, s[2], s[3], 4, 'wait'] : null; }
    const jt = job && job.tr, nt = next && next.tr, from = jt && this.pile(jt, jt.seed + (this.style !== 'modern' && jt.kind === 'carry' ? 5003 : 0)), to = nt && this.pile(nt, nt.seed), F = this.plan.foot, start = from || to || [F[1] + 4, 0, 0], end = to || start; let t0 = job ? job.end : -1e9;
    if (from && to && jt.far[0] !== nt.far[0]) { const p = this.trail(w, 'mv', job, from, to, jt.seed), T = Math.max(.1, Math.min(p.L / WALK, next.t - t0)), f = (t - t0) / T; if (f < 1) { const q = along(p, f * p.L); return [q[0], 0, q[2], q[3], 1, 'walk']; } t0 += T; }
    const a = this.idle(w, end), b = jt && jt.far[0] === nt?.far[0] ? start : end, d0 = Math.hypot(a[0] - b[0], a[2] - b[2]) || 1, d1 = Math.hypot(a[0] - end[0], a[2] - end[2]) || 1, go = (t - t0) * WALK / d0, ret = next ? (next.t - t) * WALK / d1 : 9;
    if (go >= 1 && ret >= 1 && rand(w.id, 16) < .62) { const s = this.supply(w, a, nt ? next : job, t0 + d0 / WALK, next ? next.t - d1 / WALK : this.plan.total, t); if (s) return s; }
    if (go >= 1 && ret >= 1) return rand(w.id, 15) < .72 ? [a[0], 0, a[2], a[3], 0, 'prep', (nt || jt).e] : [a[0], 0, a[2], a[3], 4, 'wait'];
    const o = go < ret ? b : end, f = clamp(Math.min(go, ret), 0, 1), h = Math.atan2(a[0] - o[0], a[2] - o[2]); return [mix(o[0], a[0], f), 0, mix(o[2], a[2], f), go < ret ? h : h + Math.PI, 1, 'wait'];
  }
  // 小運搬: 出番を待つあいだ、石灰・水・小物を現場の際まで届ける。休憩中は数えない時計で往復する。
  supply(w, a, job, from, to, t) {
    const sky = this.plan.sky, F = this.plan.foot, id = job.t, w0 = sky.worked(from), all = sky.worked(to) - w0; if (all < 90) return null;
    const c = (w.tr ||= {}).sup?.id === id ? w.tr.sup : (w.tr.sup = (() => { const cx = (F[0] + F[1]) / 2, cz = (F[2] + F[3]) / 2, g = Math.atan2(a[2] - cz, a[0] - cx) + (rand(w.id, 17, Math.round(id)) - .5) * 1.5, r = Math.hypot(F[1] - F[0], F[3] - F[2]), q = [cx + Math.cos(g) * r, 0, cz + Math.sin(g) * r], g0 = around(F, q, q)[0]; const L = this.trail(w, 'so', id, a, g0, w.id).L; return { id, g: g0, P: L / WALK * 2.15 + 30 + rand(w.id, 18) * 40 }; })());
    const lw = sky.worked(t) - w0, n = Math.floor(lw / c.P); if (lw < 0 || n >= Math.floor(all / c.P) || c.P < 45) return null;
    const out = this.trail(w, 'so', id + n * .001, a, c.g, w.id * 3 + n), back = this.trail(w, 'sb', id + n * .001, a, c.g, w.id * 5 + n + 77), s = lw - n * c.P, To = out.L / WALK * 1.15, rest = c.P - To - back.L / WALK, pack = Math.max(0, rest) * .6;
    if (s < pack) return [a[0], 0, a[2], a[3], 0, 'work']; let u = (s - pack) / To; if (u < 1) { const q = along(out, u * out.L); return [q[0], 0, q[2], q[3], 3, 'carry', null, 1]; }
    u = s - pack - To; if (u < rest * .4) { const q = along(out, out.L); return [q[0], 0, q[2], q[3], 0, 'work']; } const q = along(back, back.L - (u - rest * .4) * WALK); return [q[0], 0, q[2], q[3] + Math.PI, 1, 'walk'];
  }
  // 下ごしらえ: 出番を待つあいだ、次に使う石や材木を刻む
  bench(a, mesh) { const e = a[6], fx = Math.sin(a[3]), fz = Math.cos(a[3]), P = (v, w) => [a[0] + fx * w, v, a[2] + fz * w]; if (e.long) { mesh.hex(boxPts(P(.72, .75), [2.4, .2, .22], a[3]), e.rgb, e.mat, [fz, 0, -fx]); for (const u of [-.8, .8]) mesh.hex(boxPts([a[0] + fx * .75 + fz * u, .31, a[2] + fz * .75 - fx * u], [.12, .62, .5], a[3]), rgb('#8a6842'), 3); } else { mesh.hex(boxPts(P(.22, .75), [.7, .44, .6], a[3]), rgb('#8a6842'), 3); mesh.hex(boxPts(P(.62, .75), [.6, .36, .45], a[3]), e.rgb, e.mat); } }
  trail(w, key, id, a, b, seed) { const c = (w.tr ||= {})[key]; if (c && c.id === id) return c; let pts = walkway(this.plan.foot, [a[0], 0, a[2]], [b[0], 0, b[2]]); if (this.style !== 'modern') pts = meander(this.plan, pts, seed); return w.tr[key] = { id, ...track(pts) }; }
  // 夜と荒天。片付けて宿へ帰り、始業に合わせて戻ってくる。
  retire(w, job, next, t, o) {
    const lag = 20 + rand(w.id, 11) * 260, home = this.plan.home, H = [home[0] + (rand(w.id, 12) - .5) * 5, 0, home[1] + (rand(w.id, 13) - .5) * 3], half = t < (o.a + o.b) / 2, first = w.setter && !job, at = half ? o.a : o.b, u = half ? t - o.a - lag : o.b - lag * .6 - t;
    const A = first ? null : this.loiter(w, job, next, at); if (!A) return; if (u < 0) return this.put(w, ...A.slice(0, 4), 0, 4, 'wait'); // 片付け・朝礼
    let s = u * WALK, B = A, c = null;
    if (w.setter) { c = this.climb(job); if (s < c.L) { const q = this.at(c, c.L - s); return this.put(w, q[0], q[1], q[2], q[4] === 1 || !half ? q[3] : q[3] + Math.PI, s * 4.4, 1, 'walk'); } s -= c.L; B = c.pts[0]; }
    const p = this.trail(w, half ? 'out' : 'in', o, B, H, w.id * 7 + Math.round(o.a)); if (s >= p.L) return; const q = along(p, s); this.put(w, q[0], 0, q[2], half ? q[3] : q[3] + Math.PI, s * 4.4, 1, 'walk');
  }
  // 据付け役が持ち場へ上がる道
  climb(job) { if (job.up?.pts) return job.up; const s = job.tr, e = s.e, t = Math.max(0, e.t0); const c = job.up = { e, p: s.p, add: true, kind: 'carry', far: haulFor(this.plan, s.p, e).far, seed: s.seed + job.i * 13, T: [t, t, t, t, t], m: 1 }; this.kept.push(c); return this.lay(c, c.seed); }
  worker(w, t, mesh) {
    const J = w.jobs, i = last(J, t, 't'), job = J[i], next = J[i + 1];
    if (!job || t >= job.end) {
      const o = this.rest; if (o) return this.retire(w, job, next, t, o);
      if (w.setter && !job) { if (!next) return; const c = this.climb(next), s = (next.t - t) * WALK; if (s < c.L) { const q = this.at(c, c.L - s); this.put(w, q[0], q[1], q[2], q[3], s * 4.4, 1, 'walk'); } else { const p = this.trail(w, 'in', next, c.pts[0], [this.plan.home[0], 0, this.plan.home[1]], w.id), d = s - c.L; if (d < p.L) { const q = along(p, d); this.put(w, q[0], 0, q[2], q[3] + Math.PI, d * 4.4, 1, 'walk'); } } return; }
      const a = this.loiter(w, job, next, t); if (!a) return; this.put(w, a[0], a[1], a[2], a[3], a[4] === 1 || a[4] === 3 ? t * 6 + w.id : t * 4 + w.id, this.on ? a[4] : 4, this.on ? a[5] : 'wait', undefined, a[6] ? a[6].long ? 4 : 1 : 2); if (a[6]) this.bench(a, mesh); if (a[7]) mesh.hex(boxPts([a[0] + Math.sin(a[3]) * .42, 1.02, a[2] + Math.cos(a[3]) * .42], [.36, .3, .32], a[3]), rgb(SACK[w.id % 4]), MAT.wood[0]); return;
    }
    const tr = job.tr, k = job.i, T = tr.T;
    if (tr.set) {
      const s = this.setAt(job), pj = J[i - 1], p = pj && this.setAt(pj), d = p ? Math.hypot(p[0] - s[0], p[2] - s[2]) : 99, dt = t - job.t, wk = d < 14 && Math.abs(p[1] - s[1]) < .5 ? d / 1.4 : 0;
      if (dt < wk) { const f = dt / wk; return this.put(w, mix(p[0], s[0], f), mix(p[1], s[1], f), mix(p[2], s[2], f), Math.atan2(s[0] - p[0], s[2] - p[2]), dt * 7, 1, 'wait'); }
      this.stage(tr, mesh); const on = t >= tr.e.t0; return this.put(w, s[0], s[1], s[2], s[3], t * 5 + k, on ? 0 : 4, on ? 'work' : 'wait', tr, toolFor(tr.e, k, this.style));
    }
    this.route(tr); const V = t >= T[3] && tr.alt || tr, loaded = tr.add ? t < T[2] : t >= T[3], out = t < T[2], m = tr.m, sled = tr.kind === 'sledge', cart = tr.kind === 'cart';
    const vary = f => tr.free ? f + Math.sin(f * Math.PI) * (rand(tr.seed, 8) - .5) * .16 : f; // 歩く速さの個人差
    const s = t < T[1] ? 0 : out ? vary((t - T[1]) / Math.max(.01, T[2] - T[1])) * V.L : t < T[3] ? V.L : V.L * (1 - vary((t - T[3]) / Math.max(.01, T[4] - T[3]))), dir = t < T[3] ? 1 : -1, moving = t >= T[1] && (out || t >= T[3]);
    const ld = this.load(tr), gap = m === 2 ? Math.max(1.3, e_len(tr, ld)) : 1.4, veh = (sled || cart) && s <= V.stop + .01; let ds, u;
    if (veh && sled) { ds = 2.4 + (k >> 1) * 1.05; u = k % 2 ? .55 : -.55; } else if (veh) { ds = k ? -3.2 : 1.2; u = k ? .3 : -.9; } else if (m <= 2) { ds = -k * gap; u = 0; } else { ds = -(k >> 1) * (sled ? 1 : gap); u = k % 2 ? .5 : -.5; }
    if (veh && V.stop < 1e8) { const f = clamp((V.stop - s) / 6, 0, 1); ds *= f; ds -= (1 - f) * (m <= 2 ? k * gap : (k >> 1) * (sled ? 1 : gap)); }
    if (t < T[1]) ds *= clamp((t - T[0]) / 3, 0, 1); else if (t > T[3]) ds *= clamp(Math.min((t - T[3]) / 7, (T[4] - t) / 4), 0, 1);
    if (sled && s + dir * ds > V.L) u *= 1 + (s + ds - V.L) * .12; if (!sled && !cart) u += (rand(w.id, 21) - .5) * .5;
    const q = this.at(V, s + dir * ds, dir), a = q[3] + (dir < 0 ? Math.PI : 0); if (q[4] === 1) u *= .3; let x = q[0] + Math.cos(a) * u, y = q[1], z = q[2] - Math.sin(a) * u, h = q[4] === 1 ? q[3] : a, pose = !moving ? 4 : loaded ? sled && veh ? 2 : cart && veh ? 1 : 3 : 1, state = moving ? loaded ? 'carry' : 'walk' : 'work';
    if (t < T[1]) { x += Math.cos(k * 2.4) * .5; z += Math.sin(k * 2.4) * .5; pose = 0; }
    const near = tr.k ? 0 : Math.min(smooth((t - T[2]) / 1.5), smooth((T[3] + 1.5 - t) / 1.5));
    if (near > 0 && k < 6) { const c = tr.st[k] ||= this.deck(tr, k) || this.spot(tr.e, Math.max(0, T[2] - .01), tr.seed + k * 13), ok = Math.abs(c[1] - tr.st[0][1]) < 1.2 ? c : tr.st[0]; x = mix(x, ok[0], near); y = mix(y, ok[1], near); z = mix(z, ok[2], near); if (near > .6) { h = ok[3]; pose = 0; } }
    if (!tr.k && t > T[2] - 40 && t < T[3] + 40 && k === 0) this.stage(tr, mesh);
    this.put(w, x, y, z, h, moving ? s * 4.4 + k * 2 : t * 5 + k * 2, pose, state, tr, near > .6 ? toolFor(tr.e, k, this.style) : 0);
    if (k === 0) this.cargo(V, t, s, dir, loaded && moving, gap, mesh);
  }
  // 立てる面がない所では、躯体から腕木で張り出した作業台を掛ける。人数分が並ぶ。
  deck(tr, k) { const s = tr.st[0]; if (!s[4]) return null; const u = (k === 0 ? 0 : (k + 1 >> 1) * (k % 2 ? .62 : -.62)), h = s[3]; return [s[0] + Math.cos(h) * u, s[1], s[2] - Math.sin(h) * u, h, 1]; }
  stage(tr, mesh) {
    const s = tr.st?.[0]; if (!s || !s[4] || s[1] < .5 || this.decks.has(tr.e)) return; this.decks.add(tr.e); const h = s[3], fx = Math.sin(h), fz = Math.cos(h), P = (u, v, w) => [s[0] + fz * u + fx * w, s[1] + v, s[2] - fx * u + fz * w], W = tr.m > 2 ? 1.7 : 1.1, md = this.style === 'modern', m = md ? MAT.metal[0] : 3, c = rgb(md ? '#9aa1a3' : '#a98a5e');
    mesh.hex(boxPts(P(0, -.05, -.1), [W * 2, .08, 1.1], h), c, m, [fz, 0, -fx]); for (const u of [-W * .85, W * .85]) { mesh.hex(beamPts(P(u, -.14, -.6), P(u, -.14, .75), .1), c, m); mesh.hex(beamPts(P(u, -.16, -.5), P(u, -1.3, .7), .09), c, m); mesh.hex(beamPts(P(u, -.05, -.62), P(u, .95, -.62), .06), c, m); } mesh.hex(beamPts(P(-W, .95, -.62), P(W, .95, -.62), .06), c, m);
  }
  setAt(job) { const tr = job.tr; tr.st ||= []; tr.st[0] ||= this.spot(tr.e, Math.max(0, tr.e.t0 - .01), tr.seed); return tr.st[job.i] ||= this.deck(tr, job.i) || this.spot(tr.e, Math.max(0, tr.e.t0 - .01), tr.seed + job.i * 13); }
  cargo(tr, t, s, dir, loaded, gap, mesh) {
    const e = tr.e, d = this.load(tr), col = e.rgb, mt = e.mat, wood = rgb('#8a6842'), veh = tr.kind === 'sledge' || tr.kind === 'cart', park = Math.min(s, tr.stop);
    const frame = v => { const q = this.at(tr, v, dir), a = q[3] + (dir < 0 ? Math.PI : 0), fx = Math.sin(a), fz = Math.cos(a), P = (u, vv, w) => [q[0] + fx * w + fz * u, q[1] + vv, q[2] + fz * w - fx * u]; return { q, a, P, box: (m, u, v2, w, z, c) => mesh.hex(boxPts(P(u, v2, w), z, a), c, m, [fx, 0, fz]) }; };
    if (veh) {
      const f = frame(park), on = loaded && s <= tr.stop + .01;
      if (tr.kind === 'sledge') { f.box(MAT.wood[0], 0, .16, 0, [1.4, .3, 2.6], wood); if (on) { f.box(mt, 0, .95, 0, [1.25, 1.2, 1.9], col); const n = tr.m / 2 * 1.05; for (const u of [-.4, .4]) mesh.hex(beamPts(f.P(u, .4, 1.2), add(this.at(tr, park + dir * (1.6 + n), dir).slice(0, 3), [0, 1.05, 0]), .05), rgb('#c2a878'), 0); } }
      else {
        f.box(3, 0, .75, -1.6, [1.3, .14, 2.4], wood); f.box(3, 0, .75, .3, [.1, .08, 1.8], wood); for (const u of [-.75, .75]) mesh.cyl(f.P(u - .06, .55, -1.6), f.P(u + .06, .55, -1.6), .55, .55, rgb('#5b4430'), 0, 9);
        if (on) f.box(mt, 0, 1.12, -1.6, e.long ? [.7, .4, 4] : [1, .6, 1.7], col);
        const ph = park * 3; f.box(0, 0, 1, 1.5, [.62, .7, 1.7], rgb('#6b5140')); f.box(0, 0, 1.25, 2.6, [.34, .4, .6], rgb('#5d4636')); for (const u of [-.2, .2]) for (const w of [.9, 2.1]) mesh.cyl(f.P(u, 0, w + Math.sin(ph + w * 3 + u) * .15), f.P(u, .7, w), .07, .09, rgb('#5d4636'), 0, 5);
      }
    }
    if (loaded && !(veh && s <= tr.stop + .01)) {
      const f = frame(s);
      if (tr.m === 1) e.long ? f.box(mt, .25, 1.42, 0, d, col) : f.box(mt, 0, 1.05, .42, d, col);
      else {
        const g = this.at(tr, s - dir * gap, dir), A = f.q, up = e.long ? 1.46 : 1.42, p0 = [A[0], A[1] + up, A[2]], p1 = [g[0], g[1] + up, g[2]], dv = norm(sub(p1, p0)); if (!(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) > .3)) { f.box(mt, 0, .8, .5, d, col); }
        else if (e.long) { const o = mul(dv, (d[2] - gap) / 2); mesh.hex(beamPts(sub(p0, o), add(p1, o), d[0]), col, mt, dv); if (e.tag === 'scaffold') mesh.hex(beamPts(add(sub(p0, o), [0, .12, 0]), add(add(p1, o), [0, .12, 0]), d[0]), col, mt, dv); }
        else { const c = mul(add(p0, p1), .5), w = tr.m > 2 ? .5 : 0; for (const u of w ? [-w, w] : [0]) { const k = [Math.cos(f.a) * u, 0, -Math.sin(f.a) * u]; mesh.hex(beamPts(add(add(p0, k), mul(dv, -.3)), add(add(p1, k), mul(dv, .3)), .08), wood, 3); } mesh.hex(boxPts([c[0], c[1] - .35 - d[1] / 2, c[2]], d, f.a), col, mt); for (const r of [-.3, .3]) mesh.hex(beamPts(add(c, mul(dv, r)), add(add(c, mul(dv, r)), [0, -.4, 0]), .03), rgb('#c2a878'), 0); }
      }
    }
    if (tr.foot && s > tr.stop - 5) { // はしご・仮設通路・斜路
      for (let i = tr.foot; i < tr.pts.length - 1; i++) {
        const a = tr.pts[i], b = tr.pts[i + 1], kd = tr.kinds[i]; if (!kd) continue;
        if (kd === 1 && this.style === 'modern') { // 工事用エレベーター
          const y = this.at(tr, s)[1], H = Math.max(a[1], b[1]) + 3, lo = Math.min(a[1], b[1]); for (const g of [-.9, .9]) mesh.hex(beamPts([a[0] + g, lo, a[2] - .9], [a[0] + g, H, a[2] - .9], .16), rgb('#b9bdb8'), MAT.metal[0]);
          for (const [v, c] of [[0, '#d9a12c'], [2.3, '#d9a12c']]) mesh.hex(boxPts([a[0], y + v - .04, a[2]], [1.9, .1, 1.7]), rgb(c), 0); for (const u of [-.9, .9]) for (const v of [-.8, .8]) mesh.hex(beamPts([a[0] + u, y, a[2] + v], [a[0] + u, y + 2.3, a[2] + v], .08), rgb('#d9a12c'), 0);
        } else if (kd === 1) { const n = tr.pts[i + 2] || b, hd = Math.atan2(n[0] - b[0], n[2] - b[2]), ox = Math.sin(hd) * .28, oz = Math.cos(hd) * .28, H = b[1] - a[1], sg = Math.sign(H), rx = Math.cos(hd) * .25, rz = -Math.sin(hd) * .25; for (const g of [-1, 1]) mesh.hex(beamPts([a[0] + ox + rx * g, Math.min(a[1], b[1]), a[2] + oz + rz * g], [a[0] + ox + rx * g, Math.max(a[1], b[1]) + .8, a[2] + oz + rz * g], .07), wood, 3); const nr = Math.min(36, Math.ceil(Math.abs(H) / .4)); for (let r = 1; r < nr; r++) { const y = a[1] + sg * Math.abs(H) * r / nr; mesh.hex(beamPts([a[0] + ox - rx, y, a[2] + oz - rz], [a[0] + ox + rx, y, a[2] + oz + rz], .045), wood, 3); } }
        else mesh.hex(beamPts([a[0], a[1] - .05, a[2]], [b[0], b[1] - .05, b[2]], kd === 3 ? 2.6 : .7, .07), rgb('#a98a5e'), 3, norm(sub(b, a)));
      }
    }
  }
  step(t, dt, mesh) {
    this.clock += dt; this.np = 0; const plan = this.plan, act = plan.active(t); this.count = { carry: 0, walk: 0, work: 0, wait: 0, prep: 0 };
    this.after = t >= plan.total - 1e-6 ? this.after + dt : 0; const tt = t + this.after;
    this.where.length = 0; (this.decks ||= new Set()).clear(); const off = plan.sky.off(tt), on = !off; this.rest = off && !off.short ? off : null; this.on = on; lanes(plan, mesh); for (const w of plan.men) this.worker(w, tt, mesh);
    const pt = (l, s) => { for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (s <= d || i === l.length - 2) { const f = clamp(s / (d || 1), 0, 1); return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f), Math.atan2(b[0] - a[0], b[2] - a[2])]; } s -= d; } };
    plan.hauls.forEach((h, hi) => {
      if (!on || !act.some(p => h.during.includes(p.id) && (h.kind === 'truck' || !p.tasks.length && !p.rms.length && !p.at))) return; const c = tt;
      const path = typeof h.path === 'function' ? h.path(t) : h.path; if (!path || path.length < 2) return;
      let L = 0; for (let i = 1; i < path.length; i++) L += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]);
      const v = h.speed || { carry: 1.7, cart: 1.5, sledge: 1.6, truck: 9 }[h.kind], n = h.n;
      for (let i = 0; i < n; i++) {
        const s0 = (c * v + i * 2 * L / n + hi * 13) % (2 * L), back = s0 > L, s = back ? 2 * L - s0 : s0, q = pt(path, s); let [x, y, z, a] = q; if (back) a += Math.PI;
        const fx = Math.sin(a), fz = Math.cos(a), sx = fz, sz = -fx, off = h.kind === 'truck' ? 2 : h.kind === 'sledge' ? (back ? 2.4 : -1.2) : .7; x += sx * off; z += sz * off;
        const seed = i + hi * 31, ph = c * (h.kind === 'truck' ? 0 : 7) + i * 2, L3 = (u, vv, ww) => [x + fx * ww + sx * u, y + vv, z + fz * ww + sz * u];
        const bx = (m, u, vv, ww, su, sv, sw, col) => mesh.hex(boxPts(L3(u, vv, ww), [su, sv, sw], a), rgb(col), MAT[m][0], [fx, 0, fz]);
        const lc = h.load || '#c9b994', lm = h.mat || 'plain';
        if (h.kind === 'carry') { this.person(x, y, z, a, ph, back ? 1 : 3, seed); if (!back) h.long ? mesh.hex(boxPts(L3(.25, 1.35, 0), [.14, .14, 3.2], a), rgb(lc), MAT[lm][0], [fx, 0, fz]) : bx(lm, 0, 1.05, .42, .5, .3, .34, lc); }
        else if (h.kind === 'truck') {
          const mix_ = h.load === 'mixer'; bx('plain', 0, .75, -1, 2.3, .4, 7.4, '#3c4246'); bx('plain', 0, 1.8, 2.2, 2.4, 2, 1.9, h.cab || '#d8dcd6'); bx('plain', 0, 2.05, 3.17, 2.1, .8, .06, '#26343c');
          for (const ww of [1.9, -2.2, -3.4]) for (const u of [-1.05, 1.05]) mesh.cyl(L3(u - .16, .5, ww), L3(u + .16, .5, ww), .5, .5, rgb('#222527'), 0, 10);
          if (mix_) mesh.cyl(L3(0, 1.9, .8), L3(0, 2.6, -4.2), 1.15, .7, rgb('#c9ccc4'), 0, 10); else if (h.load === 'dump') { bx('plain', 0, 1.7, -1.9, 2.4, 1.3, 5, '#b9862c'); if (!back) bx('soil', 0, 2.45, -1.9, 2.1, .5, 4.5, '#7d6040'); } else if (!back) bx(h.mat || 'steel', 0, 1.3, -1.6, 1.7, .6, 6, h.load || '#8b4a38');
        }
      }
    });
    this.hooks = []; plan.cranes.forEach((k, i) => { if (t >= k.t0 && t < k.t1) this.crane(k, t, mesh, i); });
    for (const f of plan.dyns) f(mesh, t, this.clock, act);
  }
  // 揚重機の姿勢。割り付けた荷を順に吊る。
  crane(k, t, mesh, idx) {
    const H = k.h, reach = k.reach, i = last(k.lifts, t, 't0'), q = k.lifts[i], c = t, m1 = (q || k.lifts[0])?.at || [k.x, k.z], m0 = k.lifts[i - 1]?.at || m1, mv = q ? smooth((t - q.t0) / 3) : 1, x = mix(m0[0], m1[0], mv), z = mix(m0[1], m1[1], mv), b1 = (q || k.lifts[0])?.base ?? 0, b0 = k.lifts[i - 1]?.base ?? b1, base = mix(b0, b1, q ? smooth((t - q.t0) / 3) : 1);
    if (k.type === 'excavator' || k.type === 'rig') return this.machine(k, q, k.lifts[i - 1], t, base, mesh, idx);
    const pol = ([px, pz]) => [Math.atan2(px - x, pz - z), clamp(Math.hypot(px - x, pz - z), reach * .15, reach)], [a0, r0] = pol(k.yard), yy = k.yy || 0, rest = yy + 2.4, nx = k.lifts[i + 1];
    // y はフックの高さ、ld は吊っている荷 { d: 寸法, sl: 綱の長さ }、low は荷を地面に置いたときのフックの高さ
    let a = a0, r = r0, y = rest, ld = null, busy = false, fill = 0, to = null; const g = (f, a1, r1) => { a = a0 + Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)) * f; r = mix(r0, r1, f); }, low = l => yy + l.d[1] + l.sl + .2;
    if (q && t < q.tf) {
      const [a1, r1] = pol([q.e.c[0], q.e.c[2]]), e = q.e, L = this.sling(k, e), drop = Math.max(.3, plan_drop(this.plan, e)), up = L.sl + .2, high = e.hi[1] + up + drop;
      if (t < q.tc) { const u = (t - q.t0 - 3) / (q.tc - q.t0 - 3); ld = L; if (u < 0) { y = mix(rest, low(L), smooth((t - q.t0) / 2)); fill = 1; } else { y = mix(low(L), high, smooth(u / .8)); g(smooth((u - .3) / .7), a1, r1); busy = true; } }
      else if (t < q.t1) { const f = 1 - clamp((t - e.t0) / Math.max(.1, e.t1 - e.t0), 0, 1); y = e.hi[1] + up + (this.plan.mesh.aux[e.v0 * 2] > 0 ? f * f * drop : drop * f); g(1, a1, r1); busy = f > 0; if (f > 0) to = L; }
      else { const u = (t - q.t1) / Math.max(.1, q.tf - q.t1); g(1 - smooth(u), a1, r1); y = mix(e.hi[1] + up, rest, smooth(u * 1.1 - .1)); busy = u < 1; }
    } else if (nx && t > nx.t0 - 2) fill = 1;
    else { // 大きな荷の合間は、漆喰・水・小物を桶や籠で揚げ、空にして降ろす
      const c = this.chore(k, q, nx, t, idx); if (c) { const [a1, r1] = pol([q.e.c[0], q.e.c[2]]), L = c.L, R = Math.max(reach * .15, r1 - .6), high = q.e.hi[1] + L.d[1] + L.sl + .25; let s = c.s; ld = L; L.full = 1;
        if (s < c.pack) { y = mix(rest, low(L), smooth(s / 3)); L.full = clamp((s - 3) / (c.pack - 5), 0, 1); fill = 2; } else if ((s -= c.pack) < c.up) { const u = s / c.up; y = mix(low(L), high, smooth(u / .85)); g(smooth((u - .3) / .7), a1, R); busy = true; }
        else if ((s -= c.up) < c.un) { y = high; g(1, a1, R); L.full = 1 - clamp((s - 2) / (c.un - 4), 0, 1); } else if ((s -= c.un) < c.dn) { const u = s / c.dn; y = mix(high, low(L), smooth((u - .12) / .88)); g(1 - smooth(u / .7), a1, R); L.full = 0; busy = true; } else { y = low(L); L.full = 0; } }
    }
    if (nx && t > nx.t0 - 2 && t < nx.t0) { const L = this.sling(k, nx.e); mesh.hex(boxPts([k.yard[0], yy + L.d[1] / 2, k.yard[1]], L.d), nx.e.rgb, nx.e.mat, L.ax); }
    if (this.on && (q && t - q.tf < CHORE || nx && nx.t0 - t < 3600)) for (const u of [-1, 1]) { const h = a0 + Math.PI / 2, X = k.yard[0] + Math.sin(h) * u * 1.5, Z = k.yard[1] + Math.cos(h) * u * 1.5; this.person(X, yy, Z, Math.atan2(k.yard[0] - X, k.yard[1] - Z), c * 5 + u, fill ? 0 : 4, idx * 2 + u + 90, fill > 1 ? 2 : 0); } // 荷受け場の玉掛け
    const top = Math.max(base + H, k.type === 'tower' ? 0 : y + 1.6);
    const fx = Math.sin(a), fz = Math.cos(a), P = (u, v, w) => [x + fx * w + fz * u, v, z + fz * w - fx * u]; this.hooks[idx] = { p: P(0, y, r), load: ld || to ? 1 : 0, busy }; const bm = (p, q, w, col, m = 'metal') => mesh.hex(beamPts(p, q, w), rgb(col), MAT[m][0], norm(sub(q, p)));
    const lattice = (p, q, w, col, n) => { const d = sub(q, p), ax = Math.abs(d[1]) > Math.hypot(d[0], d[2]) ? [fx, 0, fz] : norm([-d[0] * d[1], d[0] * d[0] + d[2] * d[2], -d[2] * d[1]]), sd = [fz, 0, -fx], cn = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => add(mul(sd, i * w / 2), mul(ax, j * w / 2))), th = w * .11; for (const o of cn) bm(add(p, o), add(q, o), th, col); for (let i = 0; i < n; i++) { const g = i / n, h = (i + 1) / n; for (let e = 0; e < 4; e++) { const o1 = cn[e], o2 = cn[(e + 1) % 4]; bm(add(add(p, mul(d, g)), i % 2 ? o1 : o2), add(add(p, mul(d, h)), i % 2 ? o2 : o1), th * .6, col); } } };
    const rope = (p, q, w = .05) => bm(p, q, w, '#3a3630', 'plain'), hook = p => {
      const f = [p[0], y, p[2]], L = ld || to; rope(p, f, k.type === 'tower' ? .1 : .05); mesh.hex(boxPts(f, [.28, .36, .28]), rgb('#3a3a38'), 0); if (!L) return; const d = L.d, v = y - .2 - L.sl, C = [f[0], v - d[1] / 2, f[2]], w = k.type === 'tower' ? .06 : .04;
      if (L.tub) { const R = d[0] / 2, md = L.tub === 'steel'; mesh.cyl([C[0], v - d[1], C[2]], [C[0], v, C[2]], R * .82, R, rgb(md ? '#d2a02c' : L.tub === 'iron' ? '#4b4f50' : '#8d6a42'), md || L.tub === 'iron' ? 0 : 3, 10); if (L.full > .05) mesh.cyl([C[0], v - .1, C[2]], [C[0], v - .1 + .22 * L.full, C[2]], R * .9, R * .5, L.rgb, L.mat, 8); for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) rope([f[0], y - .15, f[2]], [C[0] + i * R, v, C[2] + j * R], w); return; }
      if (ld) mesh.hex(boxPts(C, d), L.rgb, L.mat, L.ax); const X = Math.min(d[0] * .36, L.half), Z = Math.min(d[2] * .36, L.half); // 玉掛けの綱
      for (const [i, j] of d[0] < .5 && d[2] >= .5 ? [[0, -1], [0, 1]] : d[2] < .5 && d[0] >= .5 ? [[-1, 0], [1, 0]] : [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rope([f[0], y - .15, f[2]], [C[0] + i * X, v - .02, C[2] + j * Z], w);
    };
    if (k.type === 'tower') { // 起伏ジブ式クライミングクレーン
      const col = k.color || '#c8452f', tip = P(0, 0, r); lattice([x, base, z], [x, top, z], 2.1, col, Math.round(H / 3)); const piv = P(0, top + 1.5, 1.2), up = Math.sqrt(Math.max(4, reach * reach * 1.05 - r * r)), T = [tip[0], top + 1.5 + up, tip[2]];
      mesh.hex(boxPts(P(0, top + 1, -2.2), [3.2, 1.6, 7.5], a), rgb('#d9d6cc'), 0); mesh.hex(boxPts(P(0, top + 1.8, -5.4), [3.4, 2.4, 1.8], a), rgb('#7f8486'), 0); mesh.hex(boxPts(P(2, top + 2.3, 1), [1.4, 2, 1.8], a), rgb('#4f6b77'), 0);
      lattice(piv, T, 1.4, col, 12); const mt = P(0, top + 10, -3); bm(P(0, top + 1.5, -1), mt, .3, col); bm(P(0, top + 1.5, -5), mt, .3, col); rope(mt, T, .12); hook(T); if (this.plan.sky.air_?.night > .3) for (const v of [T, add(mt, [0, .5, 0])]) mesh.hex(boxPts(v, [.7, .7, .7]), [255, 60, 40], MAT.lamp[0], [0, 1, 0]);
    } else if (k.type === 'tread') { // 踏み車クレーン
      const T = P(0, top, r), wr = k.wheel || 2.1, w = '#8d6a42', m = 'wood'; for (const [u, v] of [[-1.4, -1.6], [1.4, -1.6], [1.4, 1.4], [-1.4, 1.4]]) { bm(P(u, base, v), P(u * .25, base + H * .55, v * .2), .24, w, m); bm(P(u, base + .15, v), P(-u, base + .15, v), .24, w, m); bm(P(u, base + .15, v), P(u, base + .15, -v), .24, w, m); }
      const J = P(0, base + H * .5, 0); bm(J, T, .34, w, m); bm(P(0, base, -.2), P(0, base + H * .72, -.2), .34, w, m); rope(P(0, base + H * .72, -.2), T, .06); const C = P(0, base + wr + .25, -2.2 - wr * .3), n = 12, rot = y * 2.2 / wr; // 綱を巻いた長さだけ車が回る
      for (const u of [-.55, .55]) for (let i = 0; i < n; i++) { const q = i / n * 6.283 + rot, q2 = (i + 1) / n * 6.283 + rot, o = g => add(C, add([fz * u, Math.sin(g) * wr, -fx * u], [fx * Math.cos(g) * wr, 0, fz * Math.cos(g) * wr])); bm(o(q), o(q2), .14, w, m); if (i % 3 === 0) bm(add(C, [fz * u, 0, -fx * u]), o(q), .09, w, m); }
      if (this.on) this.person(C[0], C[1] - wr + .05, C[2], a, y * 9, busy ? 1 : 4, idx + 70); rope(C, P(0, base + H * .72, -.2)); hook(T);
    } else if (k.type === 'steam') { // 鉄骨の上を自走する蒸気クレーン
      const col = '#4d5a55', T = P(0, top, r), J = P(0, base + 1.6, .9), M = P(0, base + H * .62, -.6); mesh.hex(boxPts(P(0, base + .3, 0), [3, .6, 3.6], a), rgb('#3a3f40'), 17); mesh.hex(boxPts(P(0, base + 1.1, -.4), [2.4, 1, 3], a), rgb(col), 0); mesh.cyl(P(0, base + 1.6, -1.3), P(0, base + 3.6, -1.3), .55, .5, rgb('#2f3233'), 0, 9); mesh.cyl(P(0, base + 3.6, -1.3), P(0, base + 5, -1.3), .16, .2, rgb('#2f3233'), 0, 7);
      lattice(J, T, .7, col, 8); bm(P(-.7, base + 1.6, -.6), M, .16, col); bm(P(.7, base + 1.6, -.6), M, .16, col); rope(M, T, .07); rope(M, P(0, base + 1.6, -1.8), .07); if (this.on) this.person(...P(1.1, base + .6, .9), a, c * 4, busy ? 0 : 4, idx + 60); if (busy) for (let n = 0; n < 4; n++) { const u = (c * .35 + n / 4) % 1; mesh.hex(boxPts(add(P(0, base + 5.2 + u * 5, -1.3), [u * 1.6, 0, u * .6]), [.4 + u, .4 + u, .4 + u], u * 3), rgb(u < .5 ? '#a9aba8' : '#c4c6c3'), 0); } hook(T);
    } else if (k.type === 'gin') { // 二又
      const w = '#94704a', T = P(0, top, r); bm(P(-1.6, base, r * .35), T, .2, w, 'wood'); bm(P(1.6, base, r * .35), T, .2, w, 'wood'); rope(T, P(0, base, -H * .7)); rope(T, P(-3, base, -H * .55)); rope(T, P(3, base, -H * .55)); const Z = r * .3, ro = y / .16; mesh.cyl(P(-1.2, base + .8, Z), P(1.2, base + .8, Z), .16, .16, rgb(w), 3, 8); rope(T, P(0, base + .95, Z)); // 巻胴と挺子棒
      for (const u of [-1.3, 1.3]) { bm(P(u * .82, base, Z - .35), P(u * .82, base + .85, Z), .1, w, 'wood'); bm(P(u * .82, base, Z + .35), P(u * .82, base + .85, Z), .1, w, 'wood'); for (let n = 0; n < 2; n++) { const h = ro + n * 1.571, S = Math.sin(h) * .62, C = Math.cos(h) * .62; bm(P(u, base + .8 - S, Z - C), P(u, base + .8 + S, Z + C), .06, w, 'wood'); } } if (this.on) for (const u of [-1.5, 1.5]) this.person(...P(u, base, Z - .75), a, ro * .5, busy ? 0 : 4, idx + 80 + u); hook(T);
    } else if (k.type === 'crawler') {
      const col = k.color || '#d9a12c'; for (const u of [-1.9, 1.9]) mesh.hex(boxPts(P(u, base + .55, 0), [.9, 1.1, 6.4], a), rgb('#2d3032'), 0); mesh.hex(boxPts(P(0, base + 2, -1.3), [3.2, 2, 5.4], a), rgb(col), 0); mesh.hex(boxPts(P(-1.1, base + 2.3, 1.8), [1.1, 1.9, 1.5], a), rgb('#3d5560'), 0);
      const p0 = P(0, base + 2, 1.4), T = P(0, base + Math.sqrt(Math.max(9, H * H - (r - 1) ** 2)), r); lattice(p0, T, 1.1, col, 10); rope(P(0, base + 5, -3), T, .09); bm(P(0, base + 3, -2), P(0, base + 5, -3), .2, col); hook(T);
    }
  }
  // 吊り荷の寸法と玉掛けの綱
  sling(k, e) {
    if (e.sl) return e.sl; const s = e.size, l = s.indexOf(Math.max(...s)), big = k.type === 'tower', d = e.long ? s.map((v, i) => i === l ? Math.min(v, 12) : clamp(v, .12, .45)) : s.map(v => Math.min(v, big ? 5 : 2.4)), half = big ? 2.4 : 1.3;
    return e.sl = { d, half, sl: clamp(Math.max(Math.min(d[0] * .36, half), Math.min(d[2] * .36, half)) * 1.1, .45, big ? 2.4 : 1.3), rgb: e.rgb, mat: e.mat, ax: l === 0 ? [1, 0, 0] : l === 1 ? [0, 1, 0] : [0, 0, 1] };
  }
  // 合間の小荷。作業時間帯の中で、次の荷までに往復できる回数だけ繰り返す
  chore(k, q, nx, t, idx) {
    if (!q || !this.on || t - q.tf > CHORE) return null; const w = this.plan.sky.shift(t); if (!w) return null; const from = Math.max(q.tf, w[0] + 120), end = Math.min(nx ? nx.t0 - 3 : k.t1, w[1] - 60, q.tf + CHORE);
    const c = q.ch ||= (() => { const v = WIND[k.type], dy = Math.max(2, q.e.hi[1] - (k.yy || 0)), md = k.type === 'tower' || k.type === 'crawler', ir = k.type === 'steam', wood = NAME.get(q.e.mat) === 'wood', L = { d: md ? [1.5, 1.4, 1.5] : [.95, .7, .95], sl: md ? 1.3 : .75, tub: md ? 'steel' : ir ? 'iron' : 'wood', rgb: rgb(md ? '#8d9290' : ir ? '#6a4a3a' : wood ? '#b08a58' : '#d8cfb8'), mat: 0 }; return { L, pack: 24, up: 8 + k.reach * .5 + dy / v, un: 26, dn: 6 + k.reach * .5 + dy / v / 1.3, gap: 6 + rand(idx, Math.round(q.t0) % 9973) * 25 }; })();
    const P = c.pack + c.up + c.un + c.dn + c.gap, u = t - from, n = Math.floor(u / P); if (u < 0 || n >= Math.floor((end - from) / P)) return null; c.s = u - n * P; return c;
  }
  machine(k, q, prev, t, base, mesh, idx) {
    if (!q) q = k.lifts[0]; if (!q) return; const bm = (p, r, w, col) => mesh.hex(beamPts(p, r, w), rgb(col), MAT.metal[0], norm(sub(r, p)));
    const pos = l => l.pos ||= (() => { const e = l.e, dz = k.type === 'rig' ? 0 : e.c[2] > k.z ? -5 : 5, px = e.c[0], pz = e.c[2] + dz, y = this.plan.support(px, pz, e.hi[1] + .3, Math.max(0, l.t0)); return [px, y > -900 ? y : k.type === 'rig' ? 0 : base, pz]; })();
    const b = pos(q), a = prev ? pos(prev) : b, u = smooth((t - q.t0) / 1.6), px = mix(a[0], b[0], u), py = mix(a[1], b[1], u), pz = mix(a[2], b[2], u); let f = clamp((t - q.t0 - 1.4) / Math.max(.1, q.t1 - q.t0 - 1.4), 0, 1), nl = k.lifts[last(k.lifts, t, 't0') + 1], wn = this.on && this.plan.sky.shift(t);
    if (k.type === 'excavator') {
      // 約18秒で一すくい。次の場所へ移るまで、同じ所で掘り続ける
      const D = q.t1 - q.t0 - 1.4; if (f < 1) f = f * Math.max(1, Math.round(D / 18)) % 1; else { const from = Math.max(q.t1, wn ? wn[0] + 60 : 0), end = wn ? Math.min(nl ? nl.t0 : k.t1, wn[1] - 30, q.t1 + CHORE) : 0, n = Math.floor((t - from) / 18); f = t >= from && n < Math.floor((end - from) / 18) ? (t - from) / 18 - n : 0; }
      const w = Math.sin(f * Math.PI), aa = Math.atan2(q.e.c[0] - px, q.e.c[2] - pz) + 1.4 * smooth((f - .4) / .25) * (1 - smooth((f - .82) / .18)), F = Math.sin(aa), G = Math.cos(aa), Q = (uu, v, ww) => [px + F * ww + G * uu, py + v, pz + G * ww - F * uu];
      for (const s of [-1.2, 1.2]) mesh.hex(boxPts(Q(s, .45, 0), [.6, .9, 4], aa), rgb('#2d3032'), 0); mesh.hex(boxPts(Q(0, 1.8, -.6), [2.6, 1.5, 3.4], aa), rgb('#dba52d'), 0); mesh.hex(boxPts(Q(-.8, 2.6, .6), [.9, 1.5, 1.3], aa), rgb('#38505a'), 0);
      const e = Q(.3, 4.4 + w * .6, 3.4), g = Q(.3, f < .4 ? 2 - 2.6 * smooth(f / .3) : mix(-.6, 2.6, smooth((f - .4) / .25)) - .6 * smooth((f - .82) / .18), 5.6 - w * .8); bm(Q(.3, 1.8, 1), e, .42, '#dba52d'); bm(e, g, .32, '#dba52d'); mesh.hex(boxPts(g, [1.1, .8, .9], aa), rgb('#3d3d3b'), 0); if (f > .3 && f < .74) mesh.hex(boxPts(add(g, [0, .5, 0]), [.9, .35, .75], aa), q.e.rgb, MAT.soil[0]);
    } else {
      mesh.hex(boxPts([px, py + .5, pz - 3.8], [3.6, 1, 5]), rgb('#2d3032'), 0); mesh.hex(boxPts([px, py + 1.9, pz - 4.4], [3, 1.8, 5]), rgb('#3b78a0'), 0); mesh.hex(boxPts([px, py + 11, pz - .8], [.8, 22, .9]), rgb('#c9ccc8'), 17); const y = f < 1 ? mix(18, 1, f) : mix(1, 18, smooth((t - q.t1) / 25)); mesh.cyl([px, py + y - 1, pz], [px, py + Math.min(21, y + 14), pz], .5, .5, rgb('#74706a'), 17, 8);
    }
  }
}
const track = pts => { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2])); return { pts, cum, L: cum.at(-1) }; };
const along = ({ pts, cum }, s) => { let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; const a = pts[i - 1], b = pts[i] || a, f = clamp((s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), 0, 1); return [mix(a[0], b[0], f), 0, mix(a[2], b[2], f), Math.atan2(b[0] - a[0], b[2] - a[2])]; };
const e_len = (tr, d) => tr.e.long ? d[2] * .72 : 1.5, plan_drop = (p, e) => e.v0 === undefined ? 0 : p.mesh.aux[e.v0 * 2];
