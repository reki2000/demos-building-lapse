// 作業員の宿と、現場の通路。
import { MAT, rgb, rand, boxPts } from './geom.js';
// 建物・資材置き場・木・搬入路から離れた場所に宿を建てる。夜は全員ここへ戻る。
export function lodge(p) {
  const M = p.meta; p.lamps = []; if (M.home) { p.home = M.home; p.lamps.push([M.home[0], 4, M.home[1], M.era === 'modern' ? 16 : 26]); if (M.era === 'modern') p.lamps.push([40, 5, 42, 13]); return; }
  const own = p.els.filter(e => e.ph && e.lo[1] < 6), R = Math.min(M.size * .9, Math.max(...own.map(e => Math.max(Math.abs(e.lo[0]), e.hi[0], Math.abs(e.lo[2]), e.hi[2]))) + 9), n = Math.max(1, Math.min(6, Math.round(Math.sqrt(M.crew) / 3)));
  const pts = [...p.places.map(q => [q.x, q.z]), ...p.cranes.flatMap(k => [[k.x, k.z], k.yard]), ...p.hauls.flatMap(h => h.path.flatMap((a, i, l) => i ? [0, .25, .5, .75, 1].map(f => [l[i - 1][0] + (a[0] - l[i - 1][0]) * f, l[i - 1][2] + (a[2] - l[i - 1][2]) * f]) : []))], fix = p.els.filter(e => !e.ph && !e.rm && e.hi[1] > .5), st = M.env.stream;
  let best, bs = -1; for (let i = 0; i < 32; i++) for (const r of [R, R * 1.18, R * 1.4]) { const a = i / 32 * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r; let d = 1e9; for (const q of pts) d = Math.min(d, Math.hypot(q[0] - x, q[1] - z)); for (const e of fix) d = Math.min(d, Math.hypot((e.lo[0] + e.hi[0]) / 2 - x, (e.lo[2] + e.hi[2]) / 2 - z)); if (st) d = Math.min(d, Math.abs(x - st[0]) - st[3]); const s = Math.min(d, 5 + n * 3) + (x > 0 && z < 0 ? 1.5 : 0) - r / R - 5 * Math.max(0, Math.cos(a - Math.atan2(Math.cos(M.cam.yaw), Math.sin(M.cam.yaw)))); if (s > bs) { bs = s; best = [x, z]; } }
  const [x, z] = best, a = Math.atan2(-x, -z), fx = Math.sin(a), fz = Math.cos(a), jp = M.era === 'jp', P = (u, v, w) => [x + fz * u + fx * w, v, z - fx * u + fz * w], keep = p.cur; p.cur = null;
  for (let i = 0; i < n; i++) { const u0 = ((i % 3) - (Math.min(3, n) - 1) / 2) * 6.6, w0 = -3 - Math.floor(i / 3) * 6.5; p.group({ anchor: true, walk: false }, () => {
    const col = jp ? '#6f5a43' : ['#cdbb97', '#c4ad86', '#d2c3a4'][i % 3], b = (m, u, v, w, s, c) => p.box(m, P(u0 + u, v, w0 + w), s, { ry: a, c }); b(jp ? 'wood' : 'plaster', 0, 1.15, 0, [5.2, 2.3, 4], col); b('wood', -1.3, .95, 2.03, [.95, 1.9, .08], '#4f3a26'); for (const u of [.2, 1.5]) b('lamp', u, 1.35, 2.03, [.75, .7, .08], '#4a4438');
    p.hex(jp ? 'wood' : 'cloth', [P(u0 - 3, 2.2, w0 - 2.5), P(u0 + 3, 2.2, w0 - 2.5), P(u0 + 3, 2.2, w0 + 2.5), P(u0 - 3, 2.2, w0 + 2.5), P(u0 - 2.9, 4.1, w0 - .06), P(u0 + 2.9, 4.1, w0 - .06), P(u0 + 2.9, 4.1, w0 + .06), P(u0 - 2.9, 4.1, w0 + .06)], { c: jp ? '#5d5140' : '#9c8250' }); }); }
  p.cur = keep; p.home = [x + fx * .6, z + fz * .6]; p.lamps.push([x + fx * 1.5, 2.2, z + fz * 1.5, 7 + n * 1.6]); p.place('作業員の宿', x, z);
}
// 決められた通路: 現代は安全通路、荷車道は轍
export function lanes(plan, mesh) {
  const F = plan.foot, strip = (a, b, off, w, y, col, m) => { const L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < .2) return; const h = Math.atan2(b[0] - a[0], b[2] - a[2]), c = [(a[0] + b[0]) / 2 + Math.cos(h) * off, y, (a[2] + b[2]) / 2 - Math.sin(h) * off]; mesh.hex(boxPts(c, [w, .04, L + w * .5], h), rgb(col), MAT[m][0]); };
  const path = (l, f) => { for (let i = 1; i < l.length; i++) f(l[i - 1], l[i]); };
  if (plan.meta.era === 'modern') { const ring = [[F[0], 0, F[2]], [F[1], 0, F[2]], [F[1], 0, F[3]], [F[0], 0, F[3]], [F[0], 0, F[2]]]; for (const l of [ring, ...plan.hauls.filter(h => h.kind !== 'truck').map(h => h.path)]) path(l, (a, b) => { strip(a, b, 0, 2.2, .05, '#4d8a63', 'asphalt'); for (const s of [-1.1, 1.1]) strip(a, b, s, .14, .07, '#e6e4da', 'plain'); }); }
  else if (!plan.meta.slope) for (const h of plan.hauls) if (h.kind === 'cart' || h.kind === 'sledge') path(h.path, (a, b) => { for (const s of h.kind === 'cart' ? [-2, -.6, .6, 2] : [-3.1, -2.1, 2.1, 3.1]) strip(a, b, s, .24, .02, '#77664a', 'soil'); });
}
