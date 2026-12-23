import { boxPts, clamp } from '../engine/geom.js';
export const SKY = {
  temperate: { skyLo: [.62, .74, .86], skyHi: [.17, .34, .64] },
  desert: { skyLo: [.86, .78, .64], skyHi: [.2, .4, .7] },
  warm: { skyLo: [.82, .78, .72], skyHi: [.18, .36, .66] },
};
export const ground = (g1, g2, dirt) => ({ g1, g2, dirt });
// 目地をずらした組積壁。holes: 壁の始点からの距離 s 〜 s+w、高さ y0〜y1 を抜く。
export function wall(p, m, a, b, y0, y1, th, o = {}) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, ry = Math.atan2(-uz, ux), rows = Math.max(1, Math.round((y1 - y0) / (o.course || .5))), h = (y1 - y0) / rows, bl = o.len || 1;
  for (let r = 0; r < rows; r++) {
    const y = y0 + (r + .5) * h; let seg = [[0, L]];
    for (const q of o.holes || []) if (y > q.y0 && y < q.y1) seg = seg.flatMap(([s, e]) => [[s, Math.min(e, q.s)], [Math.max(s, q.s + q.w), e]]).filter(([s, e]) => e - s > .02);
    for (const [s, e] of seg) {
      const cuts = [s]; let x = Math.floor(s / bl) * bl + (r % 2 ? bl / 2 : 0); while (x < e) { if (x > s + bl * .3 && x < e - bl * .3) cuts.push(x); x += bl; } cuts.push(e);
      for (let i = 0; i < cuts.length - 1; i++) { const c = (cuts[i] + cuts[i + 1]) / 2; p.hex(m, boxPts([a[0] + ux * c, y, a[1] + uz * c], [cuts[i + 1] - cuts[i], h, th], ry), { ...o.el, k: (o.k || 0) + (o.kf ? o.kf(y) : y) }); }
    }
  }
}
export const tree = (p, x, z, s = 1) => p.group({ anchor: true, walk: false }, () => {
  p.cyl('wood', [x, 0, z], [x, 2.4 * s, z], .2 * s, .13 * s, { c: '#5d4a34', n: 6 });
  for (const [dx, y, dz, r] of [[0, 3.4, 0, 1.7], [.8, 2.9, .4, 1.15], [-.7, 3, -.6, 1.2], [.1, 4.5, -.1, 1.15]]) { p.cyl('leaf', [x + dx * s, (y - r * .75) * s, z + dz * s], [x + dx * s, y * s, z + dz * s], r * .5 * s, r * s, { c: '#4e6a37', n: 8 }); p.cyl('leaf', [x + dx * s, y * s, z + dz * s], [x + dx * s, (y + r * .8) * s, z + dz * s], r * s, r * .3 * s, { c: '#5a7a3f', n: 8 }); }
});
// 作業小屋と資材置き場
export function yard(p, name, x, z, kind) {
  const f = x < 0 ? -1 : 1; p.place(name, x, z); const o = { anchor: true, walk: false };
  p.group(o, () => {
    for (const [dx, dz] of [[-2, -1.5], [2, -1.5], [2, 1.5], [-2, 1.5]]) p.box('wood', [x + dx, 1.2, z + dz], [.18, 2.4, .18]);
    p.hex('wood', [[x - 2.5, 2.3, z - 2], [x + 2.5, 2.3, z - 2], [x + 2.5, 2.3, z + 2], [x - 2.5, 2.3, z + 2], [x - 2.5, 3.3, z - .05], [x + 2.5, 3.3, z - .05], [x + 2.5, 3.3, z + .05], [x - 2.5, 3.3, z + .05]], { c: '#8c7450' });
    const m = { stone: ['ashlar', '#c6b797'], wood: ['wood', '#b08655'], tile: ['tile', '#ab6248'], brick: ['brick', '#a45e48'], lime: ['plaster', '#e6dfcd'], iron: ['metal', '#5b6063'], slate: ['slate', '#5a6472'], glass: ['stained', '#6688aa'] }[kind];
    for (let i = 0; i < 6; i++) kind === 'wood' ? p.box(m[0], [x + f * (3.6 + (i % 3) * .35), .2 + Math.floor(i / 3) * .3, z], [.3, .3, 4.2], { c: m[1] }) : p.box(m[0], [x + f * (3.4 + (i % 3) * .85), .3 + Math.floor(i / 3) * .55, z + (i % 2) * .3], [.75, .55, .9], { c: m[1] });
  });
}
export { clamp };
