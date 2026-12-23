import { Plan } from '../engine/plan.js';
import { mix } from '../engine/geom.js';
import { SKY, yard, tree } from './common.js';
export default () => {
  const p = new Plan({ id: 'pagoda', name: '五重塔', sub: '江戸初期の純木造塔 · 東寺五重塔の規模を参考', spec: '一辺 9.5 m · 相輪まで 54.8 m · 心柱は初重から頂部まで', start: '2月着工', size: 40, height: 56, crew: 60, month: 2, era: 'jp', cam: { yaw: .6, pitch: .2, dist: 104, target: [0, 24, 0] }, env: { ...SKY.temperate, sun: [.6, .6, .52], site: [0, 0, 20, 19], g1: '#566d3b', g2: '#7f8c4c', dirt: '#b09a78' }, cut: [2, 0] });
  yard(p, '番匠小屋（木割・刻み）', -28, -8, 'wood'); yard(p, '瓦窯', 28, -10, 'tile'); yard(p, '石置き場', -27, 12, 'stone'); yard(p, '壁土・漆喰', 27, 13, 'lime');
  for (let i = 0; i < 16; i++) { const a = i * .393 + .15; if (Math.sin(a) > .75) continue; tree(p, Math.cos(a) * (43 + i % 3 * 6), Math.sin(a) * (42 + i % 4 * 5), 1.3 + i % 3 * .4); }
  const B = [4.75, 4.4, 4.05, 3.7, 3.35], h = [6.2, 4.6, 4.4, 4.2, 4.2], rise = [3, 2.9, 2.8, 2.7, 5.2], ov = [4.5, 4.35, 4.2, 4.1, 4.1], y = [1.2]; for (let i = 0; i < 5; i++) y.push(y[i] + h[i] + rise[i]);
  const red = '#8f3f2c', wd = '#a5804f', top = y[5], side = [(u, v) => [u, v], (u, v) => [v, -u], (u, v) => [-u, -v], (u, v) => [-v, u]], n1 = ['初重', '二重', '三重', '四重', '五重'];
  p.pit(-7.2, 7.2, -7.2, 7.2, 1.2, 'dig', { ny: 2, nx: 6, nz: 6 });
  p.phase('dig', '地業', '軟らかい土を取り除き、粘土と砂を薄く敷いては突き固める', 25, { crew: 3 });
  p.phase('ki', '基壇と礎石', '版築の上に切石の基壇を築き、柱の位置に礎石を据える。中央は心柱を受ける心礎', 50, { crew: 4 });
  for (let l = 0; l < 4; l++) for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) p.box('soil', [-5.4 + i * 3.6, -1.05 + l * .3, -5.4 + j * 3.6], [3.6, .3, 3.6], { k: l, drop: 0, c: '#9a7f5c' });
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) p.box('soil', [-5.5 + i * 2.2, .45, -5.5 + j * 2.2], [2.2, .9, 2.2], { k: 5, drop: 0, c: '#a38862' });
  for (let s = 0; s < 4; s++) for (let i = 0; i < 6; i++) for (let q = 0; q < 2; q++) { const [x, z] = side[s](-5.75 + i * 2.3 + .3, 6.9), w = [2.3, .55]; p.box('ashlar', [x, .225 + q * .45, z], s % 2 ? [w[1], .45, w[0]] : [w[0], .45, w[1]], { k: 6 + q, c: '#b6b0a1' }); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) p.box('ashlar', [-6 + i * 2.4, 1.02, -6 + j * 2.4], [2.38, .28, 2.38], { k: 8, c: '#bdb7a8' });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) p.box('ashlar', [0, .12 + i * .24, s * (8.3 - i * .36)], [3.4, .24, .38], { k: 9 + i, c: '#b6b0a1' });
  p.phase('shin', '心柱を立てる', '太い檜を三本継いだ心柱。塔の揺れとは別に動き、相輪だけを支える', 20, { crew: 3 });
  p.box('ashlar', [0, 1.26, 0], [1.5, .22, 1.5], { k: 0, c: '#a59f90' }); p.cyl('wood', [0, 1.36, 0], [0, 14, 0], .46, .43, { k: 1, c: '#b28a57', n: 8, walk: false });
  const late = []; const post = (x, z, a, b, r, k, c = wd) => p.cyl('wood', [x, a, z], [x, b, z], r, r * .94, { k, c, n: 8, walk: false });
  const roof = l => { const X = B[l], O = X + ov[l], I = l < 4 ? B[l + 1] + .1 : .75, yo = y[l] + h[l] - .35, yi = y[l + 1] - .3, m = l < 4 ? 2 : 3, n = 8;
    for (let s = 0; s < 4; s++) { const P = (f, r, d) => { const [x, z] = side[s](mix(O, I, r) * f, mix(O, I, r)); return [x, mix(yo, yi, r) - (l < 4 ? .3 : .55) * Math.sin(r * Math.PI) + .8 * Math.abs(f) ** 5 * (1 - r) + d, z]; };
      for (let i = 0; i < n; i++) { const a = -1 + 2 * i / n, b = a + 2 / n;
        p.group({ k: 6 + i * .01, walk: false, ph: 'l' + l }, () => { for (const f of [.25, .75]) { const g = mix(a, b, f); p.beam('wood', P(g, 0, -.12), P(g, 1, -.12), .15, .19, { c: red }); } });
        for (let r = 0; r < m; r++) { const q = [P(a, r / m, 0), P(b, r / m, 0), P(b, (r + 1) / m, 0), P(a, (r + 1) / m, 0)], up = d => q.map(w => [w[0], w[1] + d, w[2]]); p.hex('wood', [...up(-.03), ...up(.12)], { ph: 'l' + l, k: 7 + r * .1, c: '#c9a873', walk: false }); p.hex('kawara', [...up(.13), ...up(.35)], { ph: 'kawara', k: -l * 10 + r, c: '#6f777d', walk: false, drop: .8 }); } }
      p.group({ ph: 'kawara', k: -l * 10 + 5, walk: false }, () => { for (let i = 0; i < 4; i++) p.beam('kawara', P(1, i / 4, .4), P(1, (i + 1) / 4, .4), .32, .4, { c: '#5a6167' }); p.box('kawara', P(1, .01, .6), [.5, .55, .5], { c: '#565d63' }); }); } };
  for (let l = 0; l < 5; l++) {
    const X = B[l], Y = y[l], E = Y + h[l], c = [-1, -.36, .36, 1].map(f => f * (X - .25)), id = 'l' + l, t = E - 1.7;
    p.phase(id, `${n1[l]}の軸組と軒`, l === 0 ? '礎石に柱を立て、貫と台輪で固める。三手先の組物を積み、軒を深く張り出す' : l === 4 ? '最上重は勾配を強め、四方の隅木を頂部の露盤へ集める' : '下の重の上に柱盤を渡し、少し小さい重を積み重ねる。各重は釘に頼らず載っている', [95, 80, 76, 72, 84][l], { crew: 6, par: 8 });
    const a = [-10.6, 10.6]; for (const s of [0, 1, 2, 3]) { const A = side[s](a[0], 10.6), Q = side[s](a[1], 10.6), o = side[s](0, 1), lo = l ? Math.round((y[l] + 1.4) / 2.9) * 2.9 : 0, hi = l < 4 ? Math.round((y[l + 1] + 1.4) / 2.9) * 2.9 : 43.5; p.scaffold(A, Q, o, lo, hi, { rm: 'kai', k0: -9, bay: 3.55, lift: 2.9, r: .08, width: 1.2, gap: .1 }); }
    if (l) for (const u of [-1, 1]) { p.box('wood', [u * (X - .25), Y - .14, 0], [.34, .3, 2 * X], { k: 0, c: wd }); p.box('wood', [0, Y - .14, u * (X - .25)], [2 * X, .3, .34], { k: 0, c: wd }); }
    if (l) for (const u of [-1, 1]) for (const f of [0, 1]) p.box('wood', f ? [u * .36 * (X - .25), Y - .14, 0] : [0, Y - .14, u * .36 * (X - .25)], f ? [.26, .28, 2 * X - .8] : [2 * X - .8, .28, .26], { k: .1, c: wd });
    if (l === 1 || l === 3) p.cyl('wood', [0, l === 1 ? 14 : 28, 0], [0, l === 1 ? 28 : top + .4, 0], l === 1 ? .43 : .4, l === 1 ? .4 : .34, { k: .5, c: '#b28a57', n: 8, walk: false });
    for (const i of [0, 1, 2, 3]) for (const j of [0, 1, 2, 3]) { const edge = i % 3 === 0 || j % 3 === 0; post(c[i], c[j], l ? Y : 1.16, edge ? t : E - .3, edge ? .27 : .3, 1, edge ? red : wd); }
    for (let s = 0; s < 4; s++) { const bx = (m, u, v, yy, su, sy, sv, o) => { const [x, z] = side[s](u, v); return p.box(m, [x, yy, z], s % 2 ? [sv, sy, su] : [su, sy, sv], o); };
      for (const f of [.12, .82]) bx('wood', 0, X - .25, Y + (t - Y) * f, 2 * X - .3, .24, .16, { k: 2, c: red, walk: false }); bx('wood', 0, X - .25, t + .1, 2 * X + .3, .22, .55, { k: 3, c: red });
      for (const q of c) p.group({ k: 4, walk: false }, () => { for (let w = 0; w < 3; w++) { bx('wood', q, X + .05 + w * .32, t + .34 + w * .42, .26, .26, 1 + w * .75, { c: red }); bx('wood', q, X + .3 + w * .68, t + .55 + w * .42, 1.25, .2, .24, { c: '#9c4a34' }); } });
      bx('wood', 0, X + 1.75, t + 1.52, 2 * X + 3.6, .22, .24, { k: 5, c: red, walk: false }); bx('wood', 0, X - .25, t + 1.2, 2 * X, .9, .2, { k: 4.5, c: red, walk: false });
      // 隅木と尾垂木
      const [ax, az] = side[s](X - .4, X - .4), [bx2, bz2] = side[s](X + ov[l] - .1, X + ov[l] - .1); p.beam('wood', [ax, E - .2 + (l < 4 ? .8 : 1.4), az], [bx2, E + .22, bz2], .26, .34, { k: 5.5, c: red, walk: false });
      if (l < 4) { const N = B[l + 1] - .25; bx('wood', 0, N, E - .12, 2 * X, .3, .32, { k: 5, c: wd }); for (const q of [-1, 1]) bx('wood', q * N * .98, N, (E + y[l + 1] - .29) / 2, .26, y[l + 1] - .29 - E, .26, { k: 5.2, c: wd, walk: false }); } else { bx('wood', 0, 1.1, E - .12, 2 * X, .3, .32, { k: 5, c: wd }); bx('wood', .7, 1.0, (E + top - 1) / 2, .26, top - 1 - E, .26, { k: 5.2, c: wd, walk: false }); bx('wood', 0, 1.0, top - .95, 2.6, .3, .3, { k: 5.3, c: wd, walk: false }); }
      for (let i = 0; i < 3; i++) { const u0 = c[i], u1 = c[i + 1], m = (u0 + u1) / 2, w = u1 - u0 - .4, lo = Y + .1, hi = t; late.push(() => p.group({ ph: 'kabe', k: 20 - l * 3, walk: false, drop: .05 }, () => { if (i === 1) { for (const q of [-1, 1]) bx('wood', m + q * w / 4, X - .27, (lo + hi - .9) / 2, w / 2 - .03, hi - .9 - lo, .12, { c: red }); bx('plaster', m, X - .27, hi - .45, w, .9, .12, { c: '#f1eee4' }); } else { bx('plaster', m, X - .27, (lo + hi) / 2, w, hi - lo, .12, { c: '#f1eee4' }); bx('wood', m, X - .18, mix(lo, hi, .52), w * .72, (hi - lo) * .34, .1, { c: '#40654f' }); } })); }
      if (l) late.push(() => p.group({ ph: 'kabe', k: 21 - l * 3, walk: false }, () => { const V = X + .55; bx('wood', 0, X + .3, Y + .02, 2 * X + 1.3, .12, .75, { c: '#9a7a4f' }); for (const yy of [.45, .9]) bx('wood', 0, V, Y + yy, 2 * V + .5, .1, .1, { c: red }); for (let i = 0; i < 6; i++) bx('wood', -V + i * V * .4, V, Y + .5, .1, .95, .1, { c: red }); }));
    }
    if (l === 0) p.box('wood', [0, 1.62, 0], [2 * X - .6, .12, 2 * X - .6], { k: 2.5, c: '#b8935d' });
    if (l === 4) p.phase('sorin', '相輪を上げる', '露盤・伏鉢・九輪・水煙・宝珠を、心柱の先へ一つずつ通して据える', 30, { crew: 3, par: 3 });
  }
  const br = '#6f7f68', ring = (a, b, r0, r1, k) => p.cyl('metal', [0, a, 0], [0, b, 0], r0, r1, { k, c: br, n: 14 });
  p.box('metal', [0, top + .1, 0], [2.1, 1, 2.1], { k: 0, c: br }); ring(top + .6, top + 1.3, 1, .45, 1); ring(top + 1.3, top + 12.6, .17, .1, 2); for (let i = 0; i < 9; i++) p.group({ k: 3 + i }, () => { const Y = top + 2.3 + i * .85, r = 1.15 - i * .055; p.cyl('metal', [0, Y, 0], [0, Y + .2, 0], r, r, { c: br, n: 14 }); });
  p.group({ k: 13, walk: false }, () => { for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, C = Math.cos(a), S = Math.sin(a); p.hex('metal', [[.1, 10.1, -.03], [.85, 10.4, -.03], [.85, 10.4, .03], [.1, 10.1, .03], [.08, 11.9, -.03], [.4, 11.6, -.03], [.4, 11.6, .03], [.08, 11.9, .03]].map(([x, Y, z]) => [x * C + z * S, top + Y, -x * S + z * C]), { c: '#8a9a72' }); } }); ring(top + 12.5, top + 13.4, .36, .06, 14);
  p.phase('kawara', '本瓦葺き', '上の重から順に土を置いて瓦を葺く。瓦の重みで軒と組物が落ち着く', 130, { crew: 6, par: 10, from: [['sorin', .6, 0]] });
  p.phase('kabe', '板壁・連子窓・彩色', '扉と連子窓を納め、漆喰を塗り、木部に丹を塗る', 110, { crew: 5, par: 8, from: [['kawara', .5, 0]] });
  for (let l = 0; l < 5; l++) roof(l); for (const f of late) f();
  p.phase('kai', '足場の解体・落慶', '上から足場を外し、塔の全体が現れる', 30, { crew: 5, from: [['kabe', 1, 0], ['kawara', 1, 0]] });
  for (let i = 0; i < 6; i++) p.box('ashlar', [0, .06, 9.6 + i * 1.6], [2.6, .12, 1.5], { c: '#aaa391' });
  const w = ['shin', 'l0', 'l1', 'l2', 'l3', 'l4', 'sorin', 'kai'];
  p.hauls.push({ kind: 'cart', n: 2, path: [[-46, 0, 26], [-24, 0, 16.5], [-14, 0, 13]], during: ['ki'], load: '#b6b0a1', mat: 'ashlar' }, { kind: 'carry', n: 6, long: true, path: [[-24, 0, -7], [-18, 0, 0], [-14, 0, 6]], during: w, load: '#b28a57', mat: 'wood' }, { kind: 'carry', n: 5, path: [[24, 0, -7], [18, 0, 0], [14, 0, 6]], during: ['kawara', 'kabe', 'sorin', 'ki'], load: '#777e84' }, { kind: 'carry', n: 6, path: [[9, 0, 6], [18, 0, 20], [30, 0, 31]], during: ['dig'], load: '#85694a', mat: 'soil' });
  const base = t => { let b = 1.2; for (let l = 0; l < 5; l++) if (t > p.at(['l' + l, .55])) b = y[l] + h[l]; return b; };
  p.cranes.push(...[-1, 1].map(s => ({ type: 'gin', x: s * 2.2, z: -.8, h: 10, reach: 16, base, from: ['shin', 0], to: ['kawara', .1], yard: [s * 5, 14.5], load: '#b28a57', mat: 'wood' })));
  p.meta.done = '相輪まで約55 m の五重塔が完成'; return p.finish();
};
