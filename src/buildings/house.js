import { Plan } from '../engine/plan.js';
import { SKY, yard, tree, wall } from './common.js';
export default () => {
  const p = new Plan({ id: 'house', name: '木骨造住宅', sub: '16世紀風のハーフティンバー · 2階建て', spec: '間口 8.4 m · 奥行 7.2 m · 棟高 10.1 m', start: '4月着工', size: 19, height: 13, crew: 14, month: 4, days: 8, era: 'old', cam: { yaw: .62, pitch: .32, dist: 32, target: [0, 4, 0] }, env: { ...SKY.temperate, sun: [.5, .62, .62], site: [0, 0, 9, 8], g1: '#5b7a38', g2: '#87954f', dirt: '#a18a63' }, cut: [0, 6] });
  const X = 4.2, Z = 3.2, Z2 = 3.6, w = .2, xs = [-4.1, -2.05, 0, 2.05, 4.1], zs = [-1, 0, 1].map(i => i), oak = '#7a5232', ch = { x: 2.05 + 1.0, z: -1.15 };
  yard(p, '木工場（刻み・仮組み）', -12, 3, 'wood'); yard(p, 'れんが・瓦窯', 11.5, -6, 'tile'); yard(p, '石と石灰', -11.5, -7, 'lime');
  for (const [x, z, s] of [[-19, -12, 1.3], [-22, 6, 1.1], [18, -15, 1.4], [21, 5, 1.2], [3, -20, 1.5], [16, 17, .9]]) tree(p, x, z, s);
  for (const [a, b, c, d] of [[-X - .3, X + .3, -Z - .3, -Z + .3], [-X - .3, X + .3, Z - .3, Z + .3], [-X - .3, -X + .3, -Z + .3, Z - .3], [X - .3, X + .3, -Z + .3, Z - .3], [ch.x - .7, ch.x + .7, ch.z - .6, ch.z + .6]]) p.pit(a, b, c, d, .8, 'dig', { ny: 2, cell: 1 });

  p.phase('dig', '縄張り・布掘り', '外周と煙突の下だけを凍結深度まで掘る', 5, { crew: 3 });
  p.phase('foot', '割栗と石の基礎', '割栗石を突き固め、湿気を断つ石の腰壁を立ち上げる', 14, { crew: 3 });
  const ring = (y0, y1, th, m, o) => { wall(p, m, [-X - th / 2, Z], [X + th / 2, Z], y0, y1, th, o); wall(p, m, [-X - th / 2, -Z], [X + th / 2, -Z], y0, y1, th, o); wall(p, m, [-X, -Z + th / 2], [-X, Z - th / 2], y0, y1, th, o); wall(p, m, [X, -Z + th / 2], [X, Z - th / 2], y0, y1, th, o); };
  ring(-.8, 0, .6, 'rubble', { course: .4, len: 1.1 }); ring(0, .5, .42, 'rubble', { course: .25, len: .7 });
  p.box('rubble', [ch.x, -.4, ch.z], [1.4, .8, 1.2], { k: -.5 });
  p.box('soil', [-.55, .08, 0], [6.8, .16, 5.9], { c: '#9a8059', drop: 0, k: .6 });
  // 軸組
  const yS = .5, y1 = 3.1, y2 = 3.3, y3 = 5.8, seg = (a, b, o) => p.beam('wood', a, b, w, { c: oak, walk: false, ...o });
  const openings = [{ lv: 0, f: 'z', s: 1, i: 1, door: 1 }, { lv: 0, f: 'z', s: 1, i: 0 }, { lv: 0, f: 'z', s: 1, i: 3 }, { lv: 0, f: 'z', s: -1, i: 0 }, { lv: 0, f: 'z', s: -1, i: 2 }, { lv: 0, f: 'x', s: -1, i: 1 }, { lv: 0, f: 'x', s: 1, i: 2 }, { lv: 1, f: 'z', s: 1, i: 0 }, { lv: 1, f: 'z', s: 1, i: 2 }, { lv: 1, f: 'z', s: 1, i: 3 }, { lv: 1, f: 'z', s: -1, i: 1 }, { lv: 1, f: 'z', s: -1, i: 2 }, { lv: 1, f: 'x', s: -1, i: 1 }, { lv: 1, f: 'x', s: 1, i: 1 }];
  const bays = []; for (const lv of [0, 1]) { const zz = lv ? Z2 - .1 : Z; for (const s of [1, -1]) for (let i = 0; i < 4; i++) bays.push({ lv, f: 'z', s, i, a: xs[i], b: xs[i + 1], c: s * zz }); for (const s of [1, -1]) for (let i = 0; i < 3; i++) bays.push({ lv, f: 'x', s, i, a: -zz + i * 2 * zz / 3, b: -zz + (i + 1) * 2 * zz / 3, c: s * 4.1 }); }
  for (const b of bays) { b.o = openings.find(o => o.lv === b.lv && o.f === b.f && o.s === b.s && o.i === b.i); b.y0 = b.lv ? y2 + .2 : yS + .2; b.y1 = b.lv ? y3 - .2 : y1 - .2; b.P = (u, y) => b.f === 'z' ? [u, y, b.c] : [b.c, y, u]; }
  const frame = (lv, id) => {
    const zz = lv ? Z2 - .1 : Z, b0 = lv ? y2 : yS, t = lv ? y3 : y1, K = 1;
    for (const x of xs) for (const s of [-1, 1]) seg([x, b0 + .2, s * zz], [x, t - .2, s * zz], { k: K, drop: 2.4 });
    for (const x of [-4.1, 4.1]) for (const q of [-1, 1]) seg([x, b0 + .2, q * zz / 3], [x, t - .2, q * zz / 3], { k: K, drop: 2.4 });
    for (const b of bays.filter(b => b.lv === lv)) {
      const m = (b.a + b.b) / 2, h = .1;
      if (!b.o) { const r = (b.i + (b.s > 0 ? 1 : 0)) % 2, a0 = r ? b.a + h : b.b - h, a1 = r ? b.b - h : b.a + h; seg(b.P(a0, b.y0), b.P(a1, b.y1), { k: 2 }); }
      else if (b.o.door) { for (const u of [m - .55, m + .55]) seg(b.P(u, b.y0), b.P(u, b.y1), { k: 2 }); seg(b.P(m - .45, b.y0 + 1.98), b.P(m + .45, b.y0 + 1.98), { k: 3 }); }
      else { for (const u of [m - .56, m + .56]) seg(b.P(u, b.y0), b.P(u, b.y1), { k: 2 }); for (const y of [b.y0 + .75, b.y1 - .35]) seg(b.P(m - .46, y), b.P(m + .46, y), { k: 3 }); }
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) seg([xs[i] - (i ? 0 : .1), t - .1, s * zz], [xs[i + 1] + (i === 3 ? .1 : 0), t - .1, s * zz], { k: 4 });
    for (const x of [-4.1, 0, 4.1]) seg([x, t - .1, -zz + .1], [x, t - .1, zz - .1], { k: 5 });
  };
  p.phase('sill', '土台敷き', '仮組みで番付を打ったオーク材を運び、腰壁に土台を据える', 4, { crew: 3 });
  for (const s of [-1, 1]) { for (const [a, b] of [[-X, 0], [0, X]]) seg([a, yS + .1, s * Z], [b, yS + .1, s * Z]); seg([s * 4.1, yS + .1, -Z + .1], [s * 4.1, yS + .1, Z - .1]); }
  p.phase('frame0', '1階の建方', '柱・筋交い・胴差をほぞで組み、込み栓で締める', 7, { crew: 5 });
  frame(0);
  p.phase('scaf', '外部足場', '建方に続いて丸太足場を組む', 4, { crew: 3 });
  const sc = (a, b, out) => p.scaffold(a, b, out, 0, 5.7, { rm: 'strip', k0: 0, bay: 2.1, lift: 1.9, gap: .5, width: .9 });
  sc([-4.6, Z2], [4.6, Z2], [0, 1]); sc([-4.6, -Z2], [4.6, -Z2], [0, -1]); sc([-4.6, -3], [-4.6, 3], [-1, 0]); sc([4.6, -3], [4.6, 3], [1, 0]);
  p.phase('joist', '2階の床根太', '根太を壁より40 cm張り出し、上階を前へ持ち出す', 4, { crew: 4, from: [['frame0', 1, 0], ['scaf', .5, 0]] });
  const inCh = x => Math.abs(x - ch.x) < .72;
  for (let i = 0; i < 19; i++) { const x = -4.1 + i * 8.2 / 18; for (const [a, b] of inCh(x) ? [[-Z2, ch.z - .62], [ch.z + .62, Z2]] : [[-Z2, Z2]]) p.box('wood', [x, y1 + .1, (a + b) / 2], [.15, .2, b - a], { k: 0, c: oak, walk: false }); }
  for (const s of [-1, 1]) p.box('wood', [ch.x, y1 + .1, ch.z + s * .7], [1.6, .2, .15], { k: 1, c: oak, walk: false });
  for (const s of [-1, 1]) { seg([-X, y1 + .3, s * (Z2 - .1)], [X, y1 + .3, s * (Z2 - .1)], { k: 2 }); seg([s * 4.1, y1 + .3, -Z2 + .2], [s * 4.1, y1 + .3, Z2 - .2], { k: 2 }); }
  p.phase('board', '荒床', '上階の建方の作業床として床板を先に張る', 3, { crew: 3 });
  for (let i = 0; i < 22; i++) { const z = -3.3 + (i + .5) * .3; const cut = Math.abs(z - ch.z) < .75; for (const [a, b] of cut ? [[-4, ch.x - .66], [ch.x + .66, 4]] : [[-4, 0], [0, 4]]) p.box('wood', [(a + b) / 2, y1 + .23, z], [b - a, .05, .28], { c: '#b38b5a' }); }
  p.phase('frame1', '2階の建方', '張り出した根太の上に上階の軸組を組む', 7, { crew: 5 });
  frame(1);
  p.phase('roofF', '小屋組・上棟', '合掌を左右対に起こし、つなぎ梁で開きを止めて棟を上げる', 6, { crew: 5 });
  const ry = z => 10.02 - 1.12 * Math.abs(z), E = 4.1;
  for (let i = 0; i < 12; i++) { const x = -4.1 + i * 8.2 / 11; p.group({ walk: false, k: i, drop: 2 }, () => { for (const s of [-1, 1]) { if (s < 0 && inCh(x)) { p.beam('wood', [x, ry(0) - .12, 0], [x, ry(.4) - .12, -.4], .12, .16, { c: oak }); p.beam('wood', [x, ry(1.9) - .12, -1.9], [x, ry(E) - .12, -E], .12, .16, { c: oak }); } else p.beam('wood', [x, ry(0) - .12, 0], [x, ry(E) - .12, s * E], .12, .16, { c: oak }); } p.box('wood', [x, 8.0, 0], [.1, .18, inCh(x) ? .7 : 3.5], { c: oak }); }); }
  for (const z of [-.45, -1.85]) p.box('wood', [ch.x, ry(z) - .14, z], [2.3, .16, .12], { k: 20, c: oak, walk: false });
  p.box('wood', [0, ry(0) - .12, 0], [8.6, .2, .12], { k: 21, c: oak, walk: false });
  p.phase('chim', '煙突', 'れんがの煙突を基礎から床と屋根の開口を通して立ち上げる。屋根との取り合いは葺く前に作る', 14, { crew: 3, par: 3 });
  for (let i = 0; i < 38; i++) { const y = i * .29; p.box('brick', [ch.x, y + .145, ch.z], [i < 8 ? 1.2 : i > 35 ? 1.12 : .96, .29, i < 8 ? 1.05 : i > 35 ? 1 : .86], { c: i > 35 ? '#8f4e3c' : '#a35a43', walk: false }); }
  p.phase('batten', '野地・瓦桟', '垂木に桟を打ち、瓦を掛ける下地を作る', 4, { crew: 4 });
  const rows = 12, cols = 10, holeT = (x, z) => z < 0 && Math.abs(x - ch.x) < .85 && Math.abs(z - ch.z) < .62;
  for (const s of [-1, 1]) for (let r = 0; r < rows * 2; r++) { const z = E - .06 - (r + .5) * (E - .1) / (rows * 2); for (const [a, b] of s < 0 && Math.abs(z + ch.z) < .5 ? [[-4.4, ch.x - .52], [ch.x + .52, 4.4]] : [[-4.4, 0], [0, 4.4]]) p.beam('wood', [a, ry(z) - .02, s * z], [b, ry(z) - .02, s * z], .05, .04, { k: r, c: '#a37b4c', walk: false }); }
  p.phase('tile', '平瓦葺き', '軒先から棟へ重ね葺き。煙突の周りは鉛板で雨仕舞いする', 12, { crew: 5, par: 8 });
  for (const s of [-1, 1]) for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const z0 = E - r * E / rows, z1 = Math.max(0, z0 - E / rows - .04), a = -4.45 + q * .89; let x0 = a, x1 = a + .89, zm = s * (z0 + z1) / 2; if (s < 0 && Math.abs(zm - ch.z) < .62 && x1 > ch.x - .5 && x0 < ch.x + .5) { if (x0 < ch.x - .5) x1 = ch.x - .5; else if (x1 > ch.x + .5) x0 = ch.x + .5; else continue; }
    const d = .055, u = .02; p.hex('tile', [[x0, ry(z0) + u, s * z0], [x1, ry(z0) + u, s * z0], [x1, ry(z1) + u, s * z1], [x0, ry(z1) + u, s * z1], [x0, ry(z0) + u + d, s * z0], [x1, ry(z0) + u + d, s * z0], [x1, ry(z1) + u + d * .6, s * z1], [x0, ry(z1) + u + d * .6, s * z1]], { k: r, stand: i => [x0 + .3, ry(z0) + .08, s * z0, s > 0 ? Math.PI : 0] }); }
  for (let i = 0; i < 20; i++) p.cyl('tile', [-4.45 + i * .445, ry(0) + .03, 0], [-4.45 + (i + 1) * .445, ry(0) + .03, 0], .12, .12, { k: 99, n: 8 });
  p.group({ k: 100, walk: false }, () => { for (const s of [-1, 1]) p.box('metal', [ch.x + s * .53, ry(ch.z) + .12, ch.z], [.1, .1, 1], { c: '#7d858a' }); p.box('metal', [ch.x, ry(ch.z - .5) + .14, ch.z - .5], [1.16, .14, .12], { c: '#7d858a' }); });
  // 壁
  const pan = (b, th, m, o) => { const h = .1, m0 = (b.a + b.b) / 2, bx = (u0, u1, v0, v1) => { const c = b.P((u0 + u1) / 2, (v0 + v1) / 2); p.box(m, c, b.f === 'z' ? [u1 - u0, v1 - v0, th] : [th, v1 - v0, u1 - u0], o); }; p.group({ walk: false, k: b.lv, drop: .01, ...o }, () => { if (!b.o) bx(b.a + h, b.b - h, b.y0, b.y1); else { const g = b.o.door ? .65 : .66; bx(b.a + h, m0 - g, b.y0, b.y1); bx(m0 + g, b.b - h, b.y0, b.y1); if (b.o.door) bx(m0 - .45, m0 + .45, b.y0 + 2.08, b.y1); else { bx(m0 - .46, m0 + .46, b.y0, b.y0 + .65); bx(m0 - .46, m0 + .46, b.y1 - .25, b.y1); } } }); };
  const gable = (x, th, m, o) => p.prism(m, [[x - th / 2, y3, -Z2 + .1], [x - th / 2, y3, Z2 - .1], [x - th / 2, ry(0) - .25, 0]], [th, 0, 0], { walk: false, drop: .01, k: 2, ...o });
  p.phase('wattle', '木舞編み', '屋根が架かってから、柱間に割り木と小枝を編み込む', 8, { crew: 5 });
  for (const b of bays) pan(b, .05, 'wood', { c: '#8f7144' }); for (const x of [-4.1, 4.1]) { gable(x, .05, 'wood', { c: '#8f7144' }); for (const z of [-1.7, 0, 1.7]) p.beam('wood', [x, y3, z], [x, ry(z) - .2, z], .18, { c: oak, k: 1.5, walk: false }); }
  p.phase('daub', '荒壁塗り', '粘土・砂・藁を練った土を両側から押し付ける', 10, { crew: 6 });
  for (const b of bays) pan(b, .11, 'soil', { c: '#8f7049' }); for (const x of [-4.1, 4.1]) gable(x, .11, 'soil', { c: '#8f7049' });
  p.phase('dry', '乾燥', '荒壁を自然乾燥させ、ひび割れを塗り直す', 35, { fixed: true, crew: .4 });
  p.phase('plaster', '漆喰仕上げ', '石灰漆喰を塗り、木部との境をなでて納める', 9, { crew: 6 });
  for (const b of bays) pan(b, .15, 'plaster', {}); for (const x of [-4.1, 4.1]) gable(x, .15, 'plaster', {});
  p.phase('strip', '足場の解体', '外壁を仕上げた面から足場を下ろす', 3, { crew: 4 });
  p.phase('join', '建具・内装', '鉛桟の窓と扉を吊り、床板と階段を仕上げる', 12, { crew: 4 });
  for (let i = 0; i < 13; i++) p.box('wood', [-.75, .19, -2.7 + i * .45], [6.3, .05, .43], { c: '#b08a5b', k: 0 });
  p.group({ k: 1, walk: false }, () => { for (const s of [-.4, .4]) p.beam('wood', [-3.6, .2, .9 + s], [-.6, y1 + .2, .9 + s], .07, .22); for (let i = 1; i < 13; i++) p.box('wood', [-3.6 + 3 * i / 13, .2 + 3.1 * i / 13, .9], [.25, .05, .78]); });
  for (const b of bays) if (b.o) p.group({ k: 2, walk: false }, () => { const m = (b.a + b.b) / 2, bx = (mt, u, v, su, sv, th, c, off = 0) => { const q = b.P(u, v); q[b.f === 'z' ? 2 : 0] += off * b.s; p.box(mt, q, b.f === 'z' ? [su, sv, th] : [th, sv, su], { c }); };
    if (b.o.door) { for (let i = 0; i < 4; i++) bx('wood', m - .34 + i * .225, b.y0 + .94, .215, 1.88, .07, '#5f3d22', .03); for (const y of [.4, 1.5]) bx('metal', m, b.y0 + y, .84, .07, .02, '#2f2d2a', .08); }
    else { const y0 = b.y0 + .85, y1 = b.y1 - .45, c = (y0 + y1) / 2; bx('glass', m, c, .9, y1 - y0, .03, '#8fb0b4'); for (const u of [-.42, 0, .42]) bx('wood', m + u, c, .06, y1 - y0, .09, '#54361f'); for (const q of [0, .5, 1]) bx('wood', m, y0 + (y1 - y0) * q, .9, .05, .09, '#54361f'); } });
  p.box('ashlar', [xs[1] + 1.02, .2, Z + .65], [1.4, .4, .8], { k: 3 }); p.box('ashlar', [xs[1] + 1.02, .1, Z + 1.2], [1.6, .2, .5], { k: 3 });
  p.hauls.push({ kind: 'carry', n: 3, long: true, path: [[-9, 0, 3], [-7, 0, 6], [0, 0, 6]], during: ['sill', 'frame0', 'scaf', 'joist', 'board', 'frame1', 'roofF', 'batten', 'join'], load: '#7a5232', mat: 'wood' }, { kind: 'cart', n: 1, path: [[9, 0, -7], [7.5, 0, 0], [7, 0, 7]], during: ['chim', 'tile'], load: '#ab6248', mat: 'tile' }, { kind: 'carry', n: 4, path: [[-9, 0, -7], [-6.8, 0, -4], [-6.5, 0, 5]], during: ['foot', 'daub', 'plaster', 'wattle'], load: '#d9cdb4' }, { kind: 'carry', n: 3, path: [[4, 0, 5], [9, 0, 7], [13, 0, 11]], during: ['dig'], load: '#85694a', mat: 'soil' });
  p.cranes.push({ type: 'gin', x: 0, z: 8.6, h: 10.5, reach: 8.5, from: ['frame0', 0], to: ['batten', 0], serves: ['frame0', 'joist', 'frame1', 'roofF'], yard: [-3, 11], load: '#7a5232', mat: 'wood' });
  return p.finish();
};
