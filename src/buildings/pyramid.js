import { Plan } from '../engine/plan.js';
import { MAT, boxPts, clamp, rand } from '../engine/geom.js';
import { SKY } from './common.js';
export default () => {
  const HB = 115.17, H = 146.6, N = 48, dh = H / N, face = y => HB * (1 - y / H), cap = '#e9e0c8', core = '#c9ad7c';
  const p = new Plan({ id: 'pyramid', name: '大ピラミッド', sub: 'ギザ · クフ王 · 紀元前26世紀', spec: '底辺 230.3 m · 高さ 146.6 m · 石材 約230万個', start: '運搬路の形は諸説あり、直線＋巻き付き型で再現', size: 265, height: 150, crew: 1100, month: 11, home: [215, 230], multi: 2, foot: [-121, 121, -121, 121], slope: true, era: 'egypt', cam: { yaw: .62, pitch: .3, dist: 560, target: [0, 38, 30] }, env: { ...SKY.desert, sun: [-.62, .62, .5], site: [0, 30, 170, 210], g1: '#c7a46b', g2: '#d8bb82', dirt: '#cdb07a' }, cut: [0, 0, .4] });
  // 内部の部屋 (断面 x=0 で見える)。すべて本来の高さに合わせる。
  p.place('南の石切場', 135, 330); p.place('作業員の町', 215, 230); p.place('河岸の荷揚げ場', 300, 60);
  for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) if (rand(i, j) > .2) p.box('mega', [78 + i * 15, -.2 + rand(i, j, 4) * 1.6, 296 + j * 12], [12, 3 + rand(j, i) * 3, 9], { anchor: true, c: '#b99b66', walk: false });
  for (let i = 0; i < 40; i++) { const x = 190 + (i % 8) * 9, z = 205 + Math.floor(i / 8) * 11; p.group({ anchor: true, walk: false }, () => { p.box('plaster', [x, 1.4, z], [6, 2.8, 7], { c: '#b58e5f' }); p.box('wood', [x, 2.9, z], [6.4, .25, 7.4], { c: '#a07c4e' }); }); }
  p.box('water', [345, -.3, 60], [70, .9, 150], { anchor: true, walk: false }); p.box('mega', [308, .5, 60], [6, 1.2, 150], { anchor: true });
  for (let i = 0; i < 5; i++) p.group({ anchor: true, walk: false }, () => { const x = 318 + i % 2 * 9, z = 10 + i * 24; p.hex('wood', [[x - 2, .2, z - 9], [x + 2, .2, z - 9], [x + 2, .2, z + 9], [x - 2, .2, z + 9], [x - 3, 1.8, z - 13], [x + 3, 1.8, z - 13], [x + 3, 1.8, z + 13], [x - 3, 1.8, z + 13]]); p.cyl('wood', [x, 1.8, z], [x, 13, z], .2, .12); p.box('cloth', [x, 9, z], [.1, 6, 7]); });

  p.phase('level', '方位測量・岩盤の整地', '星の観測で真北を定め、岩盤を水平に削る。底辺各辺の差は数cm', 500, { crew: 3, par: 16 });
  for (let i = 0; i < 12; i++) for (const [x, z, a, b] of [[-HB - 5 + i * 20 + 5, HB + 4, 20, 9], [-HB - 5 + i * 20 + 5, -HB - 4, 20, 9], [HB + 4, -HB + i * 19.2 + 9.6, 9, 19.2], [-HB - 4, -HB + i * 19.2 + 9.6, 9, 19.2]]) p.box('mega', [x, .1, z], [a, .5, b], { c: '#dccfae' });
  p.phase('sub', '地下の間', '岩盤を斜めに掘り下げた最初の墓室。未完成のまま残された', 330, { crew: 1, from: [['level', .5, 0]] });
  p.box('mega', [0, .22, 0], [2 * HB - 4, .4, 2 * HB - 4], { drop: 0, c: '#c0a270' });

  // 部屋の占める箱 [x0,x1,y0,y1,z0,z1]
  const vox = [[-5.4, 5.4, 41, 65, -16.5, -5.2], [-3, 3, 19.5, 28.5, -3.6, 3.6]], inBox = (a0, a1, y0, y1, c0, c1) => vox.some(v => a0 < v[1] && a1 > v[0] && y0 < v[3] && y1 > v[2] && c0 < v[5] && c1 > v[4]) || (a0 < 2.2 && a1 > -2.2 && [0, .5, 1].some(f => { const z = c0 + (c1 - c0) * f; if (z < -5 || z > 72) return false; const y = z < 42 ? 42.5 - (z + 5) * .489 : 19.5 - (z - 42) * .489 + 0; const hh = z < 42 ? 9 : 2; return y1 > y - .5 && y0 < y + hh; }));
  const ids = []; const stage = [[0, 7, '最下部の積み上げ', '全体の石量のうち、およそ4割がこの低い範囲に入る。広い正面から何組も同時に運び込む', 1500], [7, 14, '女王の間・大回廊', '石を積み上げながら内部に部屋を囲い、大回廊の天井を持ち送りで狭めていく', 1500], [14, 22, '王の間と重力軽減の間', 'アスワンの花崗岩梁（最大25〜80 t）を引き上げ、王の間の上に5層の空間を重ねる', 1500], [22, 34, '上部の積み上げ', '作業面が狭くなり、運搬路は斜面に沿って回り込む', 1250], [34, N, '頂部とピラミディオン', '最後の段は石を手渡しで上げ、頂上に四角錐の冠石を据える', 750]];
  // 直線運搬路
  const SL = .125, RH = 10, W = 11, top = RH * dh;
  const ramp = (i, id) => { const y0 = i * dh, y1 = (i + 1) * dh, zs = y => face(y) + y / SL + 3, n = 5; for (let j = 0; j < n; j++) { const q0 = j / n, q1 = (j + 1) / n, P = (y, q) => { const a = face(y) - 1, b = zs(y); return [a + (b - a) * q, y * (1 - q)]; }, lo = i ? q => P(y0, q) : q => [P(y1, q)[0], 0], A = lo(q0), B = lo(q1), C = P(y1, q1), D = P(y1, q0), w = W + 2; p.hex('soil', [[-W + 30, A[1], A[0]], [W + 30, A[1], A[0]], [W + 30, B[1], B[0]], [-W + 30, B[1], B[0]], [-W + 30, D[1], D[0]], [W + 30, D[1], D[0]], [W + 30, C[1] + .05, C[0]], [-W + 30, C[1] + .05, C[0]]], { ph: id, k: i - .6 + j * .01, rm: 'dress', rk: 60 + (RH - i), drop: 0, c: '#b99665', w: 3 }); } };
  // 斜面に沿う運搬路: 各段で周長方向に進む三角断面の盛土
  const spiral = []; { let side = 0, s = 30, y = top; const SS = .11; for (let i = RH; i < N - 5; i++) { let need = dh / SS; const segs = []; while (need > .01) { const f = face(i * dh), end = -f + 7; const run = s - end; if (run <= need) { segs.push([side, s, end, 1]); need -= Math.max(run, 0); side = (side + 3) % 4; s = f - 7; if (segs.length > 5) break; } else { segs.push([side, s, s - need, 0]); s -= need; need = 0; } } let y0 = i * dh; const tot = segs.reduce((a, q) => a + Math.abs(q[1] - q[2]), 0); for (const q of segs) { const y1 = y0 + dh * Math.abs(q[1] - q[2]) / (tot || 1); spiral.push({ i, side: q[0], a: q[1], b: q[2], y0, y1, turn: q[3] }); y0 = y1; } } }
  const map = (sd, u, v) => [[u, v], [v, -u], [-u, -v], [-v, u]][sd]; // 面座標 (沿面 u, 外向き v)
  const sr = (g, id) => { const w = 7, tan = H / HB, P = (u, y, d, dy) => { const [x, z] = map(g.side, u, face(y) + d); return [x, y + dy, z]; }, f = (u, y) => [P(u, y, -.5, .1), P(u, y, w, .1), P(u, Math.max(0, y - w * tan), w * 1 * 0 + (face(Math.max(0, y - w * tan)) - face(y)) * 0, 0)]; const A = f(g.a, g.y0), B = f(g.b - (g.turn ? 7 : 0), g.y1); p.hex('soil', [A[2], B[2], B[2], A[2], A[0], B[0], B[1], A[1]], { ph: id, k: g.i - .5, rm: 'dress', rk: N - g.i, drop: 0, c: '#b99665', w: 2 }); };
  for (const [a, b, nm, note, days] of stage) {
    const id = 's' + a; ids.push(id); p.phase(id, nm, note, days, { crew: 8, par: 26, from: a ? undefined : [['level', 1, 0]] });
    for (let i = a; i < b; i++) {
      const y0 = i * dh, y1 = (i + 1) * dh, f0 = face(y0), f1 = face(y1), n = Math.max(1, Math.round(2 * f1 / 15)), g = 2 * f1 / n, ch = [];
      if (i === N - 1) { p.hex('mega', [[-f0, y0, -f0], [f0, y0, -f0], [f0, y0, f0], [-f0, y0, f0], [-.02, H, -.02], [.02, H, -.02], [.02, H, .02], [-.02, H, .02]], { c: '#e6c65e', k: i }); break; }
      if (i < RH) ramp(i, id); for (const q of spiral) if (q.i === i) sr(q, id);
      const cell = (x0, x1, z0, z1, d) => { if (inBox(x0, x1, y0, y1, z0, z1) && d < 4) { for (const [xa, xb] of [[x0, (x0 + x1) / 2], [(x0 + x1) / 2, x1]]) for (const [za, zb] of [[z0, (z0 + z1) / 2], [(z0 + z1) / 2, z1]]) cell(xa, xb, za, zb, d + 1); return; } if (inBox(x0, x1, y0, y1, z0, z1)) return; ch.push([[(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, dh, z1 - z0]]); };
      for (let q = 0; q < n; q++) for (let r = 0; r < n; r++) cell(-f1 + q * g, -f1 + (q + 1) * g, -f1 + r * g, -f1 + (r + 1) * g, 0);
      ch.sort((u, v) => u[0][2] - v[0][2] + (Math.abs(u[0][0]) - Math.abs(v[0][0])) * -.2); for (const [c, s] of ch) p.box('mega', c, s, { k: i, c: core, jit: .1, w: (s[0] * s[2]) / 225 });
      // 化粧石: 各段で同時に据え、表面の余肉は最後に削る
      const m = Math.max(1, Math.round(2 * f0 / 20)); for (let sd = 0; sd < 4; sd++) for (let j = 0; j < m; j++) { const u = (q, f) => -f + 2 * f * q / m, pt = (uu, v, y) => { const [x, z] = map(sd, uu, v); return [x, y, z]; }, e = 1.1, q = [pt(u(j, f0), f0, y0), pt(u(j + 1, f0), f0, y0), pt(u(j + 1, f1), f1 - .05, y0), pt(u(j, f1), f1 - .05, y0), pt(u(j, f1), f1, y1), pt(u(j + 1, f1), f1, y1), pt(u(j + 1, f1), f1 - .05, y1), pt(u(j, f1), f1 - .05, y1)]; p.hex('mega', q, { k: i + .4, c: '#bfa270', jit: .09, w: .5, walk: false, rm: 'dress', rk: N - i }); }
    }
  }
  const G = (id, k, m, c, s, col) => p.box(m, c, s, { ph: id, k, c: col || '#a4695a', walk: false });
  // 女王の間・大回廊・王の間
  for (const s of [-1, 1]) { G('s7', 7 + .2, 'ashlar', [s * 2.9, 22.4, 0], [.5, 4.7, 6], '#dccfae'); p.prism('ashlar', [[s * 3, 24.7, -3], [0, 27.6, -3], [0, 28.4, -3], [s * 3, 25.6, -3]], [0, 0, 6], { ph: 's7', k: 8.9, c: '#dccfae', walk: false }); } G('s7', 7, 'ashlar', [0, 19.6, 0], [8.2, .9, 9.2], '#dccfae');
  for (let j = 0; j < 12; j++) { const z = 42 - (j + .5) * 47 / 12, y = 42.5 - (z + 5) * .489; p.group({ ph: j < 7 ? 's7' : 's14', k: Math.floor((y + 5) / dh), walk: false }, () => { for (const s of [-1, 1]) for (let q = 0; q < 4; q++) { const w = 1.9 - q * .32; p.hex('ashlar', [[s * w, y + q * 2.1, z - 1.96], [s * 2.3, y + q * 2.1, z - 1.96], [s * 2.3, y + q * 2.1 - 1.92, z + 1.96], [s * w, y + q * 2.1 - 1.92, z + 1.96], [s * w, y + q * 2.1 + 2.1, z - 1.96], [s * 2.3, y + q * 2.1 + 2.1, z - 1.96], [s * 2.3, y + q * 2.1 + .18, z + 1.96], [s * w, y + q * 2.1 + .18, z + 1.96]], { c: '#e2d6b8' }); } p.hex('ashlar', [[-2.2, y - .6, z - 1.96], [2.2, y - .6, z - 1.96], [2.2, y - 2.52, z + 1.96], [-2.2, y - 2.52, z + 1.96], [-2.2, y, z - 1.96], [2.2, y, z - 1.96], [2.2, y - 1.92, z + 1.96], [-2.2, y - 1.92, z + 1.96]], { c: '#d8c9a5' }); }); }
  G('s14', 14, 'ashlar', [0, 42.3, -10.8], [13, 1.1, 13.6]); for (const s of [-1, 1]) { G('s14', 14.3, 'ashlar', [s * 5.25, 45.9, -10.8], [.5, 6.2, 11]); G('s14', 14.3, 'ashlar', [0, 45.9, -10.8 + s * 5.5], [10.6, 6.2, .6]); }
  for (let q = 0; q < 5; q++) { for (let j = 0; j < 6; j++) G('s14', 16 + q * .8, 'ashlar', [-4.4 + j * 1.76, 49.8 + q * 2.5, -10.8], [1.7, 1.5, 11.4]); for (const s of [-1, 1]) G('s14', 16.1 + q * .8, 'ashlar', [0, 51.3 + q * 2.5, -10.8 + s * 5.3], [10.8, 1.5, .8]); } for (const s of [-1, 1]) p.prism('mega', [[-5.4, 61.6, -10.8 + s * 5.7], [-5.4, 64.8, -10.8], [-5.4, 63.4, -10.8], [-5.4, 60.4, -10.8 + s * 5.2]], [10.8, 0, 0], { ph: 's14', k: 20.4, walk: false, c: '#dccfae' });

  p.phase('dress', '化粧仕上げ・運搬路の撤去', '頂上から下へ、盛土を崩しながら化粧石の余肉を削り、白く平らな斜面に磨き上げる', 1100, { ramp: false, crew: 8, par: 30 });
  for (let i = N - 2; i >= 0; i--) { const y0 = i * dh, y1 = y0 + dh, f0 = face(y0) + .12, f1 = face(y1) + .12, m = Math.max(1, Math.round(2 * f0 / 20)); for (let sd = 0; sd < 4; sd++) for (let j = 0; j < m; j++) { const pt = (uu, v, y) => { const [x, z] = map(sd, uu, v); return [x, y, z]; }, u = (q, f) => -f + 2 * f * q / m; p.hex('ashlar', [pt(u(j, f0), f0, y0), pt(u(j + 1, f0), f0, y0), pt(u(j + 1, f0), f1 - 1, y0), pt(u(j, f0), f1 - 1, y0), pt(u(j, f1), f1, y1), pt(u(j + 1, f1), f1, y1), pt(u(j + 1, f1), f1 - 1, y1), pt(u(j, f1), f1 - 1, y1)], { k: N - i, c: cap, jit: .025, walk: false, drop: .01 }); } }
  p.phase('temple', '葬祭殿・周壁', '東側に葬祭殿を建て、周壁と参道でナイル側の河岸神殿につなぐ', 420, { ramp: false, crew: 4, par: 12, from: [['dress', .7, 0]] });
  const R = HB + 14; for (let i = 0; i < 26; i++) for (let sd = 0; sd < 4; sd++) { const u = -R + (i + .5) * 2 * R / 26, [x, z] = map(sd, u, R); if (sd === 1 && Math.abs(z) < 14) continue; p.box('ashlar', [x, 3.5, z], sd % 2 ? [3, 7, 2 * R / 26] : [2 * R / 26, 7, 3], { c: '#e3d9bf', drop: 0, k: 3 }); }
  for (let i = 0; i < 22; i++) p.box('mega', [HB + 58 + i * 8, .9, 0], [8, 1.8, 9], { c: '#d6c598', k: 1 }); for (const [x, z, a, b] of [[HB + 33, -24, 38, 3], [HB + 33, 24, 38, 3], [HB + 15.5, 0, 3, 45], [HB + 52, -15, 3, 21], [HB + 52, 15, 3, 21]]) p.box('ashlar', [x, 4, z], [a, 8, b], { c: '#e3d9bf', k: 2, drop: 0 }); for (let i = 0; i < 5; i++) for (const z of [-15, 15]) p.box('ashlar', [HB + 21 + i * 6.5, 3.5, z], [2.2, 7, 2.2], { c: '#a4695a', k: 2.5 }); p.box('ashlar', [HB + 33, 8.4, -19.5], [36, 1, 11], { c: '#dccfae', k: 5 }); p.box('ashlar', [HB + 33, 8.4, 19.5], [36, 1, 11], { c: '#dccfae', k: 5 });

  // 運搬路は、据える段の作業面まで上がる。直線路の先は斜面沿いの道へ続く
  p.face = face; p.meta.foot.avoid = [30, 0, 121];
  p.ramp = (day, e) => {
    const n = Math.max(0, Math.round(e.lo[1] / dh)) + (e.soil || e.mat === MAT.soil[0] ? 0 : 1), l = Math.min(n, RH), y = l * dh, out = [[30, .05, face(y) + y / SL + 3], [30, y + .08, face(y) - 1]];
    let sd = -1; if (n > RH) for (const g of spiral) { if (g.i >= n) break; const at = (u, v) => { const [x, z] = map(g.side, u, face(v) + 3.5); return [x, v + .1, z]; }; if (g.side !== sd) { sd = g.side; out.push(at(g.a, g.y0)); } out.push(at(g.b, g.y1)); }
    return out;
  };
  p.hauls.push({ kind: 'sledge', fwd: true, n: 9, team: 20, path: [[66, 0, 318], [52, 0, 340], [31, 0, 348]], during: ids, load: '#cdb488', mat: 'mega', speed: 2.6 }, { kind: 'sledge', fwd: true, n: 4, team: 24, path: [[300, 0, 40], [200, 0, 150], [112, 0, 262], [58, 0, 336], [31, 0, 348]], during: ids, load: cap, mat: 'ashlar', speed: 2.6 }, { kind: 'carry', n: 50, path: [[178, 0, 198], [150, 0, 170], [124, 0, 124]], during: ['level', 'sub', 'dress', 'temple'], load: '#b99665', mat: 'soil', speed: 2 });
  p.meta.done = '完成。約4,000年にわたり世界一の高さを保った';
  return p.finish();
};
