import { Plan } from '../engine/plan.js';
import { SKY, yard, tree } from './common.js';
export default () => {
  const p = new Plan({ id: 'aqueduct', name: '水道橋', sub: '南仏 · ローマ時代のポン・デュ・ガール · 1世紀', spec: '最上層の長さ 275 m · 高さ 48.8 m · 三層のアーチ', start: '渇水期の7月着工', size: 150, height: 52, crew: 240, month: 7, climate: 'rome', era: 'old', multi: 2, foot: [-80, 80, -6, 6], cam: { yaw: .5, pitch: .2, dist: 262, target: [2, 14, 0] }, env: { ...SKY.warm, sun: [.52, .6, .6], site: [0, 26, 80, 34], g1: '#6d7b45', g2: '#94935c', dirt: '#b9a682', stream: [3.75, 2, 0, 9] }, cut: [2, 0] });
  const st = '#d3b988', D = [6.36, 4.56, 3.06], T1 = 21.9, T2 = 41.2, T3 = 48.8, hill = { anchor: true, c: '#8f8a62', jit: .03 };
  for (const s of [-1, 1]) { const e = s < 0 ? 117 : 137, h = (x0, x1, z0, z1, y0, y1, c) => p.hex('ground', [[s * x0, y0, -z0], [s * 215, y0, -z0], [s * 215, y0, z0], [s * x0, y0, z0], [s * x1, y1, -z1], [s * 215, y1, -z1], [s * 215, y1, z1], [s * x1, y1, z1]], { ...hill, c }); h(82, 87, 78, 40, 0, T1, '#8b8a5e'); h(e - 4, e, 44, 26, T1, T2, '#94906a'); }
  yard(p, '石切場から（下流 600 m）', -44, 42, 'stone'); yard(p, '石工の仕事場', 46, 42, 'stone'); yard(p, '型枠の木工場', -44, -36, 'wood'); yard(p, '石灰窯', 46, -36, 'lime');
  for (const [x, z, s] of [[-24, 66, 1.6], [28, 74, 1.4], [-66, 62, 1.3], [66, -60, 1.5], [-22, -62, 1.7], [24, -70, 1.4], [-70, -58, 1.2], [70, 60, 1.6]]) tree(p, x, z, s);
  // 柱とアーチの割り付け
  const sp = [15.5, 18.5, 21.5, 24.5, 19.5, 15.5], pw = 5.1; let x = -(sp.reduce((a, b) => a + b) + 7 * pw) / 2; const P1 = [], A1 = []; for (let i = 0; i < 7; i++) { P1.push([x, x + pw]); x += pw; if (i < 6) { A1.push([x, x + sp[i]]); x += sp[i]; } }
  const c2 = P1.map(q => (q[0] + q[1]) / 2); for (let i = 0; i < 2; i++) c2.unshift(c2[0] - 20.2); for (let i = 0; i < 3; i++) c2.push(c2.at(-1) + 20.2); const P2 = c2.map(c => [c - 2.2, c + 2.2]), A2 = P2.slice(1).map((q, i) => [P2[i][1], q[0]]);
  const pier = ([a, b], y0, y1, d, ch, m, o = {}) => { const n = Math.max(1, Math.round((y1 - y0) / ch)), h = (y1 - y0) / n; for (let r = 0; r < n; r++) { const y = y0 + (r + .5) * h, bat = 0; for (let i = 0; i < m; i++) for (const s of d > 3.5 ? [-1, 1] : [0]) { const f = m > 1 && r % 2 ? [0, .38, 1][i] : i / m, g = m > 1 && r % 2 ? [.38, 1][i] : (i + 1) / m; p.box('mega', [a + (b - a) * (f + g) / 2, y, s * d / 4], [(b - a) * (g - f) + bat, h, s ? d / 2 : d], { k: y, c: st, jit: .08, ...o }); } } };
  const stage = (id, k0, l, spr, A, D0, t, n, top, rm, foot, rings) => { for (let i = 0; i < A.length; i++) { const [a, b] = A[i], r = (b - a) / 2, c = [(a + b) / 2, spr(r), 0], K = k0 + i * .001; p.centring({ c, u: [1, 0, 0], d: [0, 0, D0], span: 2 * r, foot }, { k: K + (l ? 0 : i), rm, rk: -99 + i }); for (let q = 0; q < rings; q++) { const w = (D0 + .06) / rings; p.arch('mega', { c: [c[0], c[1], -(D0 + .06) / 2 + (q + .5) * w], u: [1, 0, 0], d: [0, 0, w], span: 2 * r, t, n, top }, { k: K + (l ? 0 : i) + .3 + q * .1, c: st, jit: .09 }); } } };
  p.phase('p1', '下層の橋脚', '川の水が少ない季節に岩盤を均し、最大6 tの石を目地材なしで積む。上流側は水を切る形にする', 230, { crew: 5, par: 10 });
  for (const q of P1) pier(q, 0, T1, D[0], 1.22, 2); for (const q of P1.slice(2, 6)) for (let r = 0; r < 5; r++) p.prism('mega', [[q[0] + .3, r * 1.22, -3.17], [q[1] - .3, r * 1.22, -3.17], [(q[0] + q[1]) / 2, r * 1.22, -5.4]], [0, 1.22, 0], { k: r * 1.22 + .7, c: st }); for (const s of [-1, 1]) p.box('rubble', [s * 78.4, T1 / 2, 0], [7.5, T1, D[0] - .2], { k: 21.5, drop: 0, c: '#b9a67e' });
  for (const z of [-7.2, 7.2]) for (let i = 0; i < 6; i++) p.box('wood', [3.75 - 10 + i * 4, .06, z], [3.95, .12, 2.6], { k: -9, rm: 'done', c: '#a5845a' });
  p.phase('a1', '下層のアーチ', '木の型枠を架け、両側から迫石を並べて要石で閉じる。同じ幅の輪を三列並べ、型枠を使い回す', 210, { crew: 5, par: 8, from: [['p1', .75, 0]] });
  stage('a1', 0, 0, r => T1 - 1.5 - r, A1, D[0], 1.45, 19, T1, 'p2', 0, 3);
  p.phase('p2', '中層の橋脚', '下層の上と両岸の岩の上に、同じ位置で橋脚を立てる。突き出した石は足場と型枠の受けに残す', 210, { crew: 5, par: 10 });
  for (const q of P2) { pier(q, T1, T2, D[1], 1.2, 2); for (const f of [.3, .55]) for (const s of [-1, 1]) p.box('mega', [(q[0] + q[1]) / 2, T1 + 19 * f, s * (D[1] / 2 + .25)], [.6, .5, .55], { k: T1 + 19 * f, c: st, walk: false }); }
  p.phase('a2', '中層のアーチ', '11のアーチを、中央の大きなものから両岸へ向けて架ける', 230, { crew: 5, par: 10, from: [['p2', .8, 0]] });
  stage('a2', 0, 0, r => T2 - 1.5 - r, A2, D[1], 1.35, 17, T2, 'p3', undefined, 2);
  p.phase('p3', '上層の小アーチ', '35の小さなアーチを並べ、水路を同じ勾配で支える。勾配は1 kmで約25 cm', 260, { crew: 5, par: 14 });
  const N = 35, L = 264, x3 = -127, g = L / N; for (let i = 0; i <= N; i++) { const c = x3 + i * g; pier([c - 1.45, c + 1.45], T2, T3 - 1.9, D[2], 1.14, 1, { k: i * .2 }); } for (let i = 0; i < N; i++) { const a = x3 + i * g + 1.45, b = a + g - 2.9, r = (b - a) / 2, c = [(a + b) / 2, T3 - 2.55 - r, 0], K = i * .2 + .25; p.centring({ c, u: [1, 0, 0], d: [0, 0, D[2]], span: 2 * r }, { k: K, rm: 'ch', rk: -99 + i }); p.arch('mega', { c, u: [1, 0, 0], d: [0, 0, D[2] + .05], span: 2 * r, t: .62, n: 7, top: T3 - 1.9 }, { k: K + .05, c: st }); }
  p.phase('ch', '水路', '側壁を立て、防水モルタルを塗り、板石で蓋をする', 120, { crew: 5, par: 12 });
  const M = 68, l = (L + 6) / M; for (let i = 0; i < M; i++) { const c = x3 - 3 + (i + .5) * l; p.box('mega', [c, T3 - 1.8, 0], [l, .2, D[2]], { k: 0, c: st }); for (const s of [-1, 1]) p.box('mega', [c, T3 - 1.05, s * 1.06], [l, 1.3, .86], { k: 1, c: st }); p.box('plaster', [c, T3 - 1.66, 0], [l, .08, 1.24], { k: 1.5, c: '#a8644c', walk: false }); p.box('mega', [c, T3 - .22, 0], [l, .36, 3.4], { k: 10, c: st }); }
  p.phase('done', '通水・仮設の撤去', '水を流して漏れを確かめ、型枠と足場を下ろす', 25, { crew: 3 }); p.box('ashlar', [0, T3 + .1, 0], [1.4, .28, .9], { c: '#e0cfa6' });
  const all = ['p1', 'a1', 'p2', 'a2', 'p3', 'ch', 'done']; for (const s of [-1, 1]) p.hauls.push({ kind: 'cart', n: 4, path: [[s * 40, 0, 86], [s * 36, 0, 46], [s * 34, 0, 13]], during: all, load: st, mat: 'mega' }, { kind: 'carry', n: 6, long: true, path: [[s * 40, 0, -33], [s * 36, 0, -26], [s * 34, 0, -13]], during: all, load: '#a5845a', mat: 'wood' });
  const mid = A2.map(q => (q[0] + q[1]) / 2), c = { type: 'tread', load: st, mat: 'mega' }; for (const q of P1.slice(0, 7)) p.cranes.push({ ...c, wheel: 2, x: (q[0] + q[1]) / 2 + 4, z: 11, h: 21, reach: 19, from: ['p1', 0], to: ['p2', .02], yard: [(q[0] + q[1]) / 2 + 10, 14] });
  // 両岸の岩場では、斜面の道を上って荷を届ける
  const up = m => { const s = Math.sign(m); return Math.abs(m) < 78 ? { yard: [m, 13] } : { yard: [m, 13], yy: T1, path: [[s * 79, 0, 82], [s * 93, 0, 81], [s * 99, T1 + .05, 39]] }; };
  for (const m of mid) p.cranes.push({ ...c, wheel: 1.5, x: m, z: 0, h: 18, reach: 15, base: T1, from: ['p2', 0], to: ['a2', 1], ...up(m) });
  for (let i = 0; i < mid.length; i += 1) p.cranes.push({ ...c, type: 'gin', x: mid[i], z: 2.2, h: 9, reach: 14, base: T2, from: ['p3', 0], to: ['ch', 1], ...up(mid[i]) });
  p.meta.done = '高さ約49 mの水道橋に水が通った'; return p.finish();
};
