// 作業の割付: 部材ごとに「資材置き場で積む → 運ぶ → 揚げる → 据える → 戻る」を人数分に割り当てる。
// 日程 (日) で決まった順番は崩さず、時刻を「現場の実時間 (秒)」に置き換える。1× はこの秒と同じ速さ。
// 夜・昼休み・荒天のあいだは sky.js の作業時間外なので、往復まで含めて時間内に終わる仕事だけを始める。
import { MAT, clamp, mix, rand } from './geom.js';
import { Sky } from './sky.js';
export const WALK = 1.4;
const LOADED = 1.1, LADDER = 3, LIFT = .8, WOOD = MAT.wood[0], LONG = new Set([WOOD, MAT.steel[0], MAT.metal[0]]);
const HEAVY = new Set(['ashlar', 'marble', 'rubble', 'brick', 'concrete', 'soil', 'mega', 'plaster', 'ishigaki'].map(k => MAT[k][0]));
const HOIST = { tower: 3, crawler: 2, tread: .9, gin: .8, steam: 1.6 };
// 実際の巻き上げの速さ (m/秒)。手間に余裕があれば、この速さでゆっくり揚げる
export const WIND = { tower: 1.4, crawler: .7, tread: .22, gin: .18, steam: .45 };
export const plen = l => { let s = 0; for (let i = 1; i < l.length; i++) s += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1], l[i][2] - l[i - 1][2]); return s; };

class Heap { // 早く手が空く順
  constructor() { this.a = []; }
  push(v) { const a = this.a; let i = a.push(v) - 1; while (i) { const p = (i - 1) >> 1; if (a[p].free <= a[i].free) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a, r = a[0], v = a.pop(); if (a.length) { a[0] = v; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1].free < a[c].free) c++; if (a[i].free <= a[c].free) break; [a[c], a[i]] = [a[i], a[c]]; i = c; } } return r; }
}

// 建物の外周に沿って回り込む。壁を突き抜けて歩かない。
export function around(R, a, b) {
  const [x0, x1, z0, z1] = R, W = x1 - x0, D = z1 - z0, P = 2 * (W + D);
  const on = ([x, , z]) => { const cx = clamp(x, x0, x1), cz = clamp(z, z0, z1), d = [cz - z0, x1 - cx, z1 - cz, cx - x0], m = Math.min(...d), i = d.indexOf(m); return i === 0 ? cx - x0 : i === 1 ? W + cz - z0 : i === 2 ? W + D + x1 - cx : 2 * W + D + z1 - cz; };
  const at = s => { s = (s % P + P) % P; return s < W ? [x0 + s, 0, z0] : s < W + D ? [x1, 0, z0 + s - W] : s < 2 * W + D ? [x1 - (s - W - D), 0, z1] : [x0, 0, z1 - (s - 2 * W - D)]; };
  const sa = on(a), sb = on(b), f = ((sb - sa) % P + P) % P, av = R.avoid && ((on(R.avoid) - sa) % P + P) % P, dir = (av ? av > f : f <= P / 2) ? 1 : -1, L = dir > 0 ? f : P - f, out = [at(sa)];
  const cs = [0, W, W + D, 2 * W + D].map(c => ((dir * (c - sa)) % P + P) % P).filter(d => d > .01 && d < L - .01).sort((p, q) => p - q);
  for (const d of cs) out.push(at(sa + dir * d)); out.push(at(sb)); return out;
}

// 線分 a→b が建物の外周を横切るか
const crosses = ([x0, x1, z0, z1], a, b) => { let lo = 0, hi = 1; for (const [p, d, l, h] of [[a[0], b[0] - a[0], x0, x1], [a[2], b[2] - a[2], z0, z1]]) { if (Math.abs(d) < 1e-6) { if (p <= l || p >= h) return false; continue; } const u = (l - p) / d, v = (h - p) / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); } return hi - lo > 1e-4; };
export const walkway = (R, a, b) => crosses(R, a, b) ? [a, ...around(R, a, b), b] : [a, b];

// 決められた通路のない人の歩き方。曲がり角の取り方も膨らみも一人ずつ違う。
export function meander(plan, pts, seed) {
  const R = plan.foot, cx = (R[0] + R[1]) / 2, cz = (R[2] + R[3]) / 2, wide = clamp((R[1] - R[0] + R[3] - R[2]) * .05, .9, 4.5), n = pts.length, r = k => rand(seed, k, 5), habit = r(0);
  const free = (x, z) => !(x > R[0] && x < R[1] && z > R[2] && z < R[3]) && !plan.inPit(x, z), len = (a, b) => Math.hypot(b[0] - a[0], b[2] - a[2]);
  const q = pts.map((p, i) => { if (!i || i === n - 1) return p; const nx = p[0] - cx, nz = p[2] - cz, l = Math.hypot(nx, nz) || 1, o = wide * (habit * .7 + r(i) * .6), s = (r(i + 40) - .5) * Math.min(wide * 1.6, len(p, pts[i - 1]) * .3), v = [p[0] + nx / l * o - nz / l * s, 0, p[2] + nz / l * o + nx / l * s]; return free(v[0], v[2]) ? v : p; });
  const c = [q[0]]; for (let i = 1; i < n - 1; i++) { const a = q[i - 1], p = q[i], b = q[i + 1], k = (e) => { const d = len(p, e), f = Math.min(.35, 5 / (d || 1)); return [mix(p[0], e[0], f), 0, mix(p[2], e[2], f)]; }; c.push(k(a), k(b)); } c.push(q[n - 1]);
  const out = [c[0]]; for (let i = 1; i < c.length; i++) { const a = c[i - 1], b = c[i], L = len(a, b), m = Math.min(12, Math.floor(L / 5)), w = Math.min(1.5, L * .05), ux = (b[2] - a[2]) / (L || 1), uz = -(b[0] - a[0]) / (L || 1), h = r(i + 70) * 6.3, g = 1 + r(i + 90) * 2.2; for (let j = 1; j < m; j++) { const f = j / m, s = Math.sin(f * Math.PI) * w * Math.sin(h + f * g * 3.1), x = mix(a[0], b[0], f), z = mix(a[2], b[2], f); out.push(free(x + ux * s, z + uz * s) ? [x + ux * s, 0, z + uz * s] : [x, 0, z]); } out.push(b); }
  return out;
}

function prepare(plan) { // 日程によらない部材の性質
  const m = plan.mesh, q = (l, f) => l.sort((a, b) => a - b)[Math.floor((l.length - 1) * f)], own = plan.els.filter(e => e.ph && e.lo[1] < 6);
  plan.foot = plan.meta.foot || [q(own.map(e => e.lo[0]), .03) - 1.6, q(own.map(e => e.hi[0]), .97) + 1.6, q(own.map(e => e.lo[2]), .03) - 1.6, q(own.map(e => e.hi[2]), .97) + 1.6];
  plan.buildGrid();
  for (const e of plan.els) {
    if (!e.ph && !e.rm) continue;
    const s = [0, 1, 2].map(i => e.hi[i] - e.lo[i]), mat = m.col[e.v0 * 4 + 3], big = Math.max(...s), long = LONG.has(mat) && (big > 1.7 || e.tag === 'scaffold');
    e.mat = mat; e.rgb = [...m.col.subarray(e.v0 * 4, e.v0 * 4 + 3)]; e.size = s; e.vol = s[0] * s[1] * s[2]; e.wt = long ? big * .1 : HEAVY.has(mat) ? e.vol : e.vol * .08; e.long = long; e.c = [(e.lo[0] + e.hi[0]) / 2, (e.lo[1] + e.hi[1]) / 2, (e.lo[2] + e.hi[2]) / 2];
    e.trips = HEAVY.has(mat) && e.tag !== 'scaffold' ? clamp(Math.ceil(e.vol / 6), 1, plan.meta.multi || 3) : 1;
    e.team = mat === MAT.soil[0] || mat === MAT.plaster[0] ? 1 : mat === MAT.concrete[0] ? 2 : long ? (big > 2.6 ? 2 : 1) : e.vol < .12 ? 1 : e.vol < .7 || !HEAVY.has(mat) ? 2 : 4;
    // 何度も運んで築く大きな部材は、下から積み上がる
    if (e.ph && e.trips > 1) for (let i = e.v0; i < e.v1; i++) m.aux[i * 2] = 0;
    e.under = [];
    if (e.ph) { const seen = new Set(); plan.near(e, f => { if (f === e || !f.ph || seen.has(f)) return; seen.add(f); if (Math.abs(f.hi[1] - e.lo[1]) < .16 && f.lo[0] < e.hi[0] - .02 && f.hi[0] > e.lo[0] + .02 && f.lo[2] < e.hi[2] - .02 && f.hi[2] > e.lo[2] + .02) e.under.push(f); }); }
  }
}

// 使う搬入路。pts は資材置き場 → 現場の向き。
export function haulFor(plan, p, e) {
  const cache = p.hs ||= (() => { let l = plan.hauls.filter(h => h.kind !== 'truck' && h.during.includes(p.id)); if (!l.length) l = plan.hauls.filter(h => h.kind !== 'truck' && h.mat !== 'soil'); return l.map(h => ({ h, far: h.fwd || Math.hypot(h.path[0][0], h.path[0][2]) >= Math.hypot(h.path.at(-1)[0], h.path.at(-1)[2]) ? h.path : h.path.slice().reverse() })); })();
  let best, bs = 1e9; for (const q of cache) { const s = q.far.at(-1), d = Math.hypot(s[0] - e.c[0], s[2] - e.c[2]) + ((q.h.mat === 'wood') === (e.mat === WOOD) ? 0 : 1e4); if (d < bs) { bs = d; best = q; } }
  return best;
}

export function assign(plan) {
  if (!plan.foot) prepare(plan);
  const N = plan.workers, evs = [], vert = plan.vert = plan.meta.era === 'modern' ? LIFT : LADDER;
  for (const e of plan.els) { if (e.ph) evs.push({ e, p: e.ph, add: true, key: e.t0 }); if (e.rm) evs.push({ e, p: plan.byId[e.rm], add: false, key: e.tr }); }
  for (const p of plan.phases) {
    p.d0 = p.t0; p.d1 = p.t1; p.s0 = 1e12; p.s1 = 0; p.hs = null;
    if (p.at) for (let i = 0; i < 10; i++) evs.push({ e: { virtual: true, lo: p.at[0], hi: p.at[1], c: p.at[0].map((v, j) => (v + p.at[1][j]) / 2), size: [3, .2, .2], vol: .2, long: true, team: 2, trips: 1, mat: WOOD, rgb: [138, 102, 64], under: [], t0: 0, t1: 0, tr: 1e9 }, p, add: true, key: p.t0 + p.dur * i / 10 });
    if (p.fixed) evs.push({ rest: true, p, key: p.t0 + 1e-6 });
  }
  evs.sort((a, b) => a.key - b.key);
  // 揚重機。使える期間は日程のまま判定する。
  const cranes = plan.cranes.map(k => { k.d0 = plan.at(k.from); k.d1 = k.to ? plan.at(k.to) : plan.total; k.free = 0; k.lifts = []; return k; }), lifting = cranes.some(k => HOIST[k.type]);
  const nS = lifting ? Math.max(2, Math.round(N * .22)) : 0, heap = new Heap(), men = [], setters = [];
  for (let i = 0; i < N; i++) { const w = { id: i, free: 0, yard: null, jobs: [], setter: i < nS }; men.push(w); w.setter ? setters.push(w) : heap.push(w); }
  for (const h of plan.hauls) h.slots = new Set();
  // 同じ道を行く組どうしの間隔を空ける
  // pre 秒前に始まり post 秒後に終わる仕事が、作業時間の内に収まる枠を探す
  const sky = plan.sky = new Sky(plan);
  // 仕事は日程の日が来てから始める。部材一つは多数の石や材の代表なので、余る時間は据え付けの手間に充てる。
  const capable = N * (lifting ? .2 : .36);
  for (const p of plan.phases) { let q = 0; for (const v of evs) if (v.p === p && v.e && !v.e.virtual) q += v.e.trips * v.e.team; const par = plan.phases.filter(o => !o.fixed && o.d0 < p.d1 && o.d1 > p.d0).reduce((s, o) => s + Math.max(0, Math.min(o.d1, p.d1) - Math.max(o.d0, p.d0)), 0) / (p.d1 - p.d0) || 1; p.pace = clamp((p.d1 - p.d0) * 9 * 3600 * capable / par / (q || 1) / 8, 1, 900); }
  const slot = (h, w, d, pre, post) => { let i = Math.ceil(Math.max(0, d) / w - 1e-6); for (;;) { while (h.slots.has(i)) i++; const a = i * w - pre, b = sky.fit(a, pre + post); if (b <= a + 1e-6) break; i = Math.max(i + 1, Math.ceil((b + pre) / w - 1e-6)); } h.slots.add(i); return i * w; };
  let last = 0;
  const pickCrane = (v, day) => {
    const e = v.e; let best;
    for (const k of cranes) {
      if (k.move && day >= k.d0) [k.x, k.z] = k.move(day); if (day < k.d0 - 1e-9 || day >= k.d1 || k.serves && !k.serves.includes(v.p.id)) continue; const mach = k.type === 'excavator' || k.type === 'rig';
      if (mach) { if ((k.type === 'excavator') === (!v.add && !!e.soil) && (!best || k.free < best.free)) best = k; continue; }
      if (e.virtual || !v.add || e.soil || e.tag === 'scaffold' || e.hi[1] < 2.2 || e.vol < .1 && !(e.long && Math.max(...e.size) > 2.4) || best && (best.type === 'rig' || best.type === 'excavator')) continue;
      const d = Math.hypot(e.c[0] - k.x, e.c[2] - k.z), base = typeof k.base === 'function' ? k.base(day) : k.base || 0;
      if (d <= k.reach && d > k.reach * .1 && e.hi[1] < base + k.h + k.reach * .7 && (!best || k.free < best.free)) best = k;
    }
    return best;
  };
  // 揚重機が混んでいて、人手で運べる重さなら待たずに担ぎ上げる
  const crane = (v, low) => { const k = pickCrane(v, v.key); if (k?.move) [k.x, k.z] = k.move(v.key); return k && HOIST[k.type] && k.free + 9 + v.e.hi[1] / HOIST[k.type] > low + 20 && v.e.wt < (k.type === 'tower' ? .3 : 2) && v.e.lo[1] < 40 ? null : k; };
  const take = m => { const l = []; for (let i = 0; i < m && heap.a.length; i++) l.push(heap.pop()); return l; };
  for (const v of evs) {
    const p = v.p, e = v.e; let low = Math.max(last, sky.clock(v.key));
    for (const [id, f] of p.from) if (f > .999) low = Math.max(low, plan.byId[id].s1);
    if (v.rest) { p.s0 = Math.min(p.s0, low); const from = Math.max(low, ...men.map(w => w.free)) + 120, to = from + (p.d1 - p.d0 - .5) * 86400; if (!p.at && !evs.some(o => o.e && o.key > p.d0 + .01 && o.key < p.d1 - .01)) sky.shut(from, to, p.name); p.s1 = Math.max(p.s1, to); continue; }
    if (v.add) for (const f of e.under) if (f.s1 > low && f.key <= v.key) low = f.s1; if (!v.add && e.ph) low = Math.max(low, e.s1 + 1);
    const n = e.trips, work = (4 + Math.min(6, Math.cbrt(e.vol) * 1.5)) * p.pace, k = crane(v, low); let c0, c1 = 0;
    for (let j = 0; j < n; j++) {
      let c, end;
      if (k && !HOIST[k.type]) { // 掘削機・杭打機
        const d = (k.type === 'rig' ? 14 : 5) * Math.min(90, p.pace), s = sky.fit(Math.max(k.free, low - (v.add ? 0 : d)), d); c = v.add ? s : s + d; end = s + d; k.free = end; k.lifts.push({ t0: s, t1: end, e, dig: true });
      } else {
        const q = haulFor(plan, p, e), h = q.h, far = q.far, sled = h.kind === 'sledge', cart = h.kind === 'cart', m = sled ? h.team || 12 : cart ? 2 : e.team;
        const up = plan.ramp && p.ramp !== false && e.lo[1] > 1.2 ? plan.ramp(v.key, e) : null, goal = k ? [k.yard[0], 0, k.yard[1]] : [e.c[0], 0, e.c[2]], tail = up ? [...up, [e.c[0], up.at(-1)[1], e.c[2]]] : [...around(plan.foot, far.at(-1), goal), goal];
        const L = plen([...far, ...tail]) + (k?.path ? plen([...k.path, goal]) : (k?.yy || 0) * 1.6) + (k || up ? 0 : Math.abs(e.lo[1]) * vert), out = L / LOADED, back = L / WALK, g = take(m); let free = 0; for (const w of g) { const f = w.free + (w.yard && w.yard !== far[0] ? Math.hypot(w.yard[0] - far[0][0], w.yard[2] - far[0][2]) / WALK : 0); if (f > free) free = f; w.yard = far[0]; }
        const gap = sled ? m * .5 + 6 : cart ? 6 : 2.4;
        const tr = { e, add: v.add, far, up, goal, kind: h.kind, m: g.length, p, k, seed: (e.id || 0) * 7 + j * 3 + (v.add ? 0 : 1) };
        if (k) {
          const ss = setters.slice().sort((a, b) => a.free - b.free).slice(0, 2), dy = Math.max(3, e.hi[1]), h0 = dy / HOIST[k.type], hoist = clamp(work * .5, h0, Math.max(h0, dy / WIND[k.type])), ho = (k.reach > 18 ? 16 : 9) + hoist, ret = (k.reach > 18 ? 12 : 6) + Math.min(hoist * .8, dy / WIND[k.type] / 3), hs = slot(h, gap, Math.max(free + 3, k.free - out - 2, low - ho - out - 2, ss[1].free - out - 2), 3, Math.max(out + 3 + back, out + 2 + ho + work + ret)) + out + 2; c = hs + ho; end = c + Math.min(work, 150); k.free = end + ret;
          k.lifts.push({ t0: hs, tc: c, t1: end, tf: k.free, e, at: [k.x, k.z], base: typeof k.base === 'function' ? k.base(v.key) : k.base || 0 }); tr.T = [hs - 5 - out, hs - 2 - out, hs - 2, hs + 1, hs + 1 + back];
          end = c + work; ss.forEach((w, i) => { w.jobs.push({ t: Math.max(w.free, hs), end, tr: { e, set: true, p, seed: tr.seed + 11, m: 2, T: [hs, hs, hs, end, end] }, i }); w.free = Math.max(w.free, end); });
        } else if (v.add) { c = slot(h, gap, Math.max(free + 3, low - out), 3, out + work + back) + out; end = c + work; tr.T = [c - out - 3, c - out, c, end, end + back]; }
        else { const o2 = L / WALK; end = c = slot(h, gap, Math.max(free, low - o2 - work), 0, o2 + work + L / LOADED) + o2 + work; tr.T = [c - work - o2, c - work - o2, c - work, c, c + L / LOADED]; }
        g.forEach((w, i) => { w.jobs.push({ t: tr.T[0], end: tr.T[4], tr, i }); w.free = tr.T[4]; heap.push(w); });
        p.s0 = Math.min(p.s0, Math.max(0, tr.T[0]));
      }
      if (j === 0) c0 = c; if (end > c1) c1 = end;
    }
    if (v.add) { e.s0 = c0; e.s1 = c1; e.key = v.key; last = Math.max(last, c0); } else { e.sr = c1; last = Math.max(last, c1); }
    p.s0 = Math.min(p.s0, c0); p.s1 = Math.max(p.s1, c1);   }
  // 日程を秒へ置き換える
  plan.workdays = plan.total;
  for (const e of plan.els) { if (e.ph) { e.t0 = e.s0; e.t1 = e.trips > 1 ? e.s1 : Math.min(e.s1, e.s0 + 9); } if (e.rm) e.tr = e.sr; }
  let prev = 0; for (const p of plan.phases) { const dep = Math.max(0, ...p.from.filter(f => f[1] > .999).map(f => plan.byId[f[0]].t1)); p.t0 = Math.max(p.s0, dep); p.t1 = Math.max(p.s1, p.t0 + 1); p.dur = p.t1 - p.t0; p.tasks.sort((a, b) => a.t0 - b.t0); prev = Math.max(prev, p.t1); }
  plan.total = prev + 1; sky.close(plan.total);
  for (const k of cranes) { const s = ([id, f = 0]) => { const p = plan.byId[id]; return p.t0 + p.dur * f; }; k.lifts.sort((a, b) => a.t0 - b.t0); const l = k.lifts, z = l.at(-1), D = 86400; // 使う前日に据え、使い終えた翌日に外す
    if (!l.length) { k.t0 = k.t1 = 1e12; continue; } k.t0 = Math.min(l[0].t0, Math.max(s(k.from), l[0].t0 - D)); k.t1 = Math.max(z.tf ?? z.t1, Math.min(k.to ? s(k.to) : plan.total, (z.tf ?? z.t1) + D)); }
  for (const w of men) w.jobs.sort((a, b) => a.t - b.t);
  plan.men = men; plan.events = []; for (const e of plan.els) { if (e.ph) plan.events.push(e.t1); if (e.rm) plan.events.push(e.tr); } plan.events.sort((a, b) => a - b);
}
