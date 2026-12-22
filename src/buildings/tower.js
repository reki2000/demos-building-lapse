import { Plan } from '../engine/plan.js';
import { SKY, yard, tree } from './common.js';
const S = Math.sin, C = Math.cos;
export default () => {
  const p = new Plan({ id: 'tower', name: '石造りの塔', sub: '中世ヨーロッパの物見塔 · 八角形平面', spec: '高さ 18.3 m · 壁厚 1.5〜1.2 m · 4層', start: '6月着工', size: 24, height: 20, crew: 24, month: 6, days: 10, era: 'old', cam: { yaw: .55, pitch: .3, dist: 54, target: [0, 9, 0] }, env: { ...SKY.temperate, sun: [.62, .62, .5], site: [0, 0, 12, 12], g1: '#5f7a3c', g2: '#8b9455', dirt: '#a08a66' }, cut: [0, 9] });
  const R = 4.6, cr = .4, lv = [0, 4.4, 8.4, 12.4, 16.4], T = Math.tan(Math.PI / 8);
  const at = (i, s, r) => { const a = i * Math.PI / 4; return [S(a) * r + C(a) * s, C(a) * r - S(a) * s]; };
  // 壁の一辺 i の石。外周・内周の留めを共有するので角が必ず閉じる。
  const stone = (m, i, s0, s1, y0, y1, r1, r0, o) => { const L = r1 * T, l = r0 * T, f = s => Math.abs(s) > L - .01 ? Math.sign(s) * l : Math.max(-l, Math.min(l, s)), q = [at(i, s0, r1), at(i, s1, r1), at(i, f(s1), r0), at(i, f(s0), r0)]; return p.hex(m, [...q.map(v => [v[0], y0, v[1]]), ...q.map(v => [v[0], y1, v[1]])], o); };
  const course = (y, r1, r0, holes, o = {}) => { const row = Math.round(y / cr); for (let i = 0; i < 8; i++) { const L = r1 * T; let seg = [[-L, L]]; for (const h of holes) if (h.i === i && y + cr / 2 > h.y0 && y + cr / 2 < h.y1) seg = seg.flatMap(([a, b]) => [[a, Math.min(b, -h.w / 2)], [Math.max(a, h.w / 2), b]]).filter(q => q[1] - q[0] > .03); for (const [a, b] of seg) { const n = Math.max(1, Math.round((b - a) / .95)), cs = [a]; for (let j = 1; j < n + (row % 2); j++) cs.push(a + (b - a) * (j - (row % 2) * .5) / n); cs.push(b); for (let j = 0; j < cs.length - 1; j++) stone(o.m || 'ashlar', i, cs[j], cs[j + 1], y, y + cr, r1, r0, { k: y, ...o }); } } };
  yard(p, '採石場の石置き場', -15, 5, 'stone'); yard(p, '木工場', -14, -8, 'wood'); yard(p, '石灰窯・モルタル', 13, -9, 'lime');
  for (const [x, z, s] of [[-24, -18, 1.3], [-28, 4, 1.5], [22, -20, 1.2], [27, -6, 1.6], [20, 22, 1.1], [-20, 24, 1.4], [4, -27, 1.5]]) tree(p, x, z, s);
  p.pit(-5.6, 5.6, -5.6, 5.6, 1.8, 'dig', { ny: 3, nx: 6, nz: 6 });

  p.phase('dig', '縄張り・根切り', '杭と縄で八角形を割り付け、固い地盤まで1.8 m掘る', 14, { crew: 3 });
  p.phase('foot', '基礎', '荒石を石灰モルタルで固め、壁より幅の広いフーチングを築く', 24, { crew: 3 });
  for (let l = 0; l < 4; l++) course(-1.8 + l * .4, 5.3 - l * .12, 2.2, [], { m: 'rubble' });
  course(-.2, 4.75, 2.9, [], { m: 'rubble' });
  p.phase('fill', '埋め戻し・床下地', '根切りの隙間を土で埋めて突き固め、1階に砕石を敷く', 6);
  for (const [c, s] of [[[-5.3, -.9, 0], [.6, 1.8, 11.2]], [[5.3, -.9, 0], [.6, 1.8, 11.2]], [[0, -.9, -5.3], [10, 1.8, .6]], [[0, -.9, 5.3], [10, 1.8, .6]], [[-4.3, -.12, -4.3], [1.6, .24, 1.6]], [[4.3, -.12, -4.3], [1.6, .24, 1.6]], [[4.3, -.12, 4.3], [1.6, .24, 1.6]], [[-4.3, -.12, 4.3], [1.6, .24, 1.6]], [[0, -.9, 0], [4.6, 1.8, 4.6]]]) p.box('soil', c, s, { drop: 0 });

  const door = { i: 0, w: 1.4, y0: .2, y1: 2.79 }, slit = (i, y) => ({ i, w: .22, y0: y, y1: y + 1.2 });
  const holes = [door, slit(2, 1.8), slit(6, 1.8), slit(1, 5.6), slit(4, 5.6), slit(7, 5.6), slit(2, 9.6), slit(5, 9.6), slit(0, 9.6), slit(3, 13.6), slit(6, 13.6), slit(0, 13.6)];
  const names = ['1層目の壁', '2層目の壁', '3層目の壁', '4層目の壁'];
  for (let l = 0; l < 4; l++) {
    const y0 = l ? lv[l] : 0, y1 = lv[l + 1], r0 = l < 2 ? 3.1 : 3.4;
    p.phase('wall' + l, names[l], l ? '壁に差した横木で足場を継ぎ足しながら、表面の切石と内部の荒石を同じ高さで積む' : '切石の外面と荒石の芯を一段ずつ積む。入口は迫石が固まるまで木の仮枠で支える', [62, 58, 54, 52][l], { crew: 6 });
    for (let y = y0; y < y1 - .1; y += cr) course(Math.round(y * 10) / 10, R, r0, holes);
    for (let i = 0; i < 8; i++) { const w = R * T + .3, a = at(i, -w, R), b = at(i, w, R), q = i * Math.PI / 4; const ya = l ? lv[l] : 0; if (i === 0 && l === 0) continue; p.scaffold(a, b, [S(q), C(q)], ya, y1, { rm: 'strip', kf: y => y + .7, lift: (y1 - ya) / 2, bay: 2.1, width: .9, gap: .12 }); }
    if (l === 0) {
      const [cx, cz] = at(0, 0, 3.85); p.centring({ c: [cx, 1.8, cz], u: [1, 0, 0], d: [0, 0, 1.5], span: 1.4, foot: 0 }, { rm: 'fl0', rk: -99, k: 1.7 });
      p.arch('ashlar', { c: [cx, 1.8, cz], u: [1, 0, 0], d: [0, 0, 1.5], span: 1.4, t: .29, n: 9, top: 2.8 }, { k: 1.9, c: '#d6c8ab' });
    }
    const yf = y1, r = r0;
    p.phase('fl' + l, l < 3 ? `${l + 2}階の床組` : '屋上の床組', l < 3 ? '壁の段差と梁受け穴に大梁を渡し、根太と床板を張る。以後は次の壁の作業床になる' : '梁の上に勾配をつけて板を張り、鉛板で雨水を外へ流す', l < 3 ? 9 : 16, { crew: 4 });
    // 梁は壁の天端に載せ、次の層の石が端部を抱き込む
    for (const x of [-2, -.7, .7, 2]) p.box('wood', [x, yf - .16, 0], [.26, .3, 2 * Math.min(r + .02, (r * Math.SQRT2 - Math.abs(x)) + .02)], { k: 0 });
    for (let i = 0; i < 16; i++) { const x = -r + (i + .5) * r / 8, e = Math.min(r, r * Math.SQRT2 - Math.abs(x)) - .02, hole = x > .9 && x < 1.95; for (const [a, b] of hole ? [[-e, -1.7], [1.1, e]] : [[-e, e]]) p.box('wood', [x, yf + .03, (a + b) / 2], [r / 8 - .02, .07, b - a], { k: 1 }); }
    p.group({ k: 2, walk: false }, () => { const b = lv[l] + (l ? .07 : 0), n = 14; for (const s of [-.45, .45]) p.beam('wood', [1.42 + s, b, 1], [1.42 + s, yf, -1.7], .08, .22); for (let i = 1; i < n; i++) p.box('wood', [1.42, b + (yf - b) * i / n, 1 - 2.7 * i / n], [.84, .05, .24]); });
    if (l === 3) for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const x = s * r * .52, z = -r + (i + .5) * r / 4, e = Math.min(r, r * Math.SQRT2 - Math.abs(z)) - .03; if (x > 0 && z > -1.8 && z < 1.2) p.box('metal', [(1.98 + e) / 2, yf + .085, z], [e - 1.98, .04, r / 4 - .02], { k: 3, c: '#8d9499' }); else p.box('metal', [s * e / 2, yf + .085, z], [e, .04, r / 4 - .02], { k: 3, c: '#8d9499' }); }
    if (l === 1) p.phase('winter', '越冬', '霜でモルタルが凍るため石積みを止め、壁の天端を藁と堆肥で覆って春を待つ', 95, { fixed: true, closed: 'snow', crew: .3 }), p.group({ rm: 'wall2', rk: -99, walk: false }, () => { for (let i = 0; i < 8; i++) stone('cloth', i, -R * T, R * T, lv[2] + .08, lv[2] + .3, R + .05, 3.0, { c: '#b99b58' }); });
  }
  p.phase('corbel', '持ち送りと胸壁', '張り出した持ち送り石で歩廊を支え、矢狭間のある胸壁を積む', 40, { crew: 5 });
  const y = lv[4];
  for (let i = 0; i < 8; i++) for (let j = -2; j <= 2; j++) { const s = j * .82, a = at(i, s, R - .3), b = at(i, s, R + .22); p.box('ashlar', [a[0], y + .2, a[1]], [.34, .4, .9], { ry: i * Math.PI / 4, k: y }); p.box('ashlar', [b[0], y + .28, b[1]], [.34, .24, .5], { ry: i * Math.PI / 4, k: y + .1 }); }
  course(y, 4.3, 3.45, [], { k: y, m: 'rubble' });
  const R2 = 5.05, r2 = 4.35; for (let q = 0; q < 3; q++) for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const L = R2 * T; stone('ashlar', i, -L + j * L / 2, -L + (j + 1) * L / 2, y + .4 + q * .35, y + .4 + (q + 1) * .35, R2, q ? r2 : 3.45, { k: y + .5 + q }); }
  for (let i = 0; i < 8; i++) { const L = R2 * T; for (const [a, b] of [[-L, -L + .55], [-.62, .62], [L - .55, L]]) { stone('ashlar', i, a, b, y + 1.45, y + 1.95, R2, r2, { k: y + 4 }); stone('ashlar', i, a, b, y + 1.95, y + 2.05, R2 + .06, r2 - .06, { k: y + 5, c: '#d9ccb2' }); } }
  p.phase('join', '建具と目地仕上げ', '厚板の扉を鍛鉄の帯金で吊り、雨の当たる目地を詰め直す', 20, { crew: 3 });
  p.group({ stand: i => [Math.sin(i) * 1.2, 0, 5.4 + (i % 3) * .5, Math.PI] }, () => { for (let i = 0; i < 6; i++) p.box('wood', [-.575 + i * .23, 1.24, 4.2], [.22, 2.35 - Math.abs(i - 2.5) * .06, .1], { c: '#6b4629' }); for (const h of [.55, 1.25, 1.9]) p.box('metal', [0, h, 4.26], [1.3, .09, .03], { c: '#33302c' }); });
  p.phase('strip', '足場の解体', '上段から足場を外し、横木を抜いた穴を石で塞ぐ', 14, { crew: 4 });
  p.box('ashlar', [0, .08, 5.3], [1.9, .16, 1.2], { c: '#c5b797' });
  p.phase('flag', '竣工', '旗竿を立てて見張りが上がる', 3, { crew: 2 });
  p.cyl('wood', [0, y + .05, -2.6], [0, y + 6, -2.6], .07, .05); p.group({ walk: false }, () => p.box('cloth', [.92, y + 5.3, -2.6], [1.8, 1, .03], { c: '#9b2f2a' }));

  p.hauls.push({ kind: 'cart', n: 2, path: [[-12, 0, 5], [-8, 0, 8], [5, 0, 8.5]], during: ['foot', 'wall0', 'wall1', 'wall2', 'wall3', 'corbel'], load: '#c6b797', mat: 'ashlar' }, { kind: 'carry', n: 3, path: [[11, 0, -8], [8, 0, 2], [6.8, 0, 6]], during: ['foot', 'wall0', 'wall1', 'wall2', 'wall3', 'corbel', 'join'], load: '#e6dfcd' }, { kind: 'carry', n: 3, long: true, path: [[-11, 0, -7], [-7, 0, 1], [-1, 0, 7]], during: ['fl0', 'fl1', 'fl2', 'fl3', 'strip'], load: '#b08655', mat: 'wood' }, { kind: 'carry', n: 5, path: [[5.5, 0, 6], [10, 0, 8], [16, 0, 14]], during: ['dig'], load: '#85694a', mat: 'soil' });
  const fl = t => { let b = 0; for (let l = 0; l < 4; l++) if (t >= p.byId['fl' + l].t1) b = lv[l + 1] + .07; return b; };
  p.cranes.push({ type: 'tread', wheel: 1.15, x: -1.3, z: 0, h: 6, reach: 7.8, base: fl, from: ['fl0', 1], to: ['join', .2], yard: [3, 6.8], load: '#cdbfa4', mat: 'ashlar' }, { type: 'gin', x: 0, z: -9.5, h: 6.5, reach: 6, from: ['foot', 0], to: ['fl0', 1], yard: [2, -13], load: '#a59a88' });
  return p.finish();
};
