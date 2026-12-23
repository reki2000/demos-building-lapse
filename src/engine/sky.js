// 暦・太陽・天候。画面の一日は工期の一日で、着工から竣工まで全日を実時間の24時間で並べる。
// 作業できる時間帯 (日の出〜日没、昼休み、荒天) もここで決め、crew.js はその中にだけ仕事を割り付ける。
import { rand, clamp, mix } from './geom.js';
const DAY = 86400, H = 3600, RAD = Math.PI / 180, ease = (a, b, x) => { const f = clamp((x - a) / (b - a), 0, 1); return f * f * (3 - 2 * f); };
const mix3 = (a, b, f) => a.map((v, i) => mix(v, b[i], f)), mul3 = (a, f) => a.map((v, i) => v * (f[i] ?? f));
const Z = Array(12).fill(0), START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334], month = doy => { let m = 11; while (START[m] > doy) m--; return m; };
// 月ごとの出現率 (1月〜12月)。残りは晴れか曇り。
const CLIMATE = {
  north: { lat: 50, leaf: 1, rain: [.36, .34, .36, .36, .36, .34, .32, .34, .36, .42, .42, .4], snow: [.28, .26, .1, .02, 0, 0, 0, 0, 0, 0, .06, .2], fog: [.1, .1, .1, .06, .04, .03, .03, .06, .14, .18, .16, .12], storm: [.04, .04, .03, .02, .04, .07, .09, .08, .04, .05, .05, .05], dust: Z },
  rome: { lat: 41.9, leaf: .6, rain: [.36, .34, .32, .32, .24, .14, .08, .1, .26, .36, .42, .38], snow: [.03, .03, 0, 0, 0, 0, 0, 0, 0, 0, 0, .02], fog: [.1, .08, .06, .03, .02, 0, 0, 0, .04, .08, .12, .12], storm: [.03, .03, .03, .04, .05, .06, .06, .1, .12, .1, .07, .04], dust: Z },
  egypt: { lat: 30, leaf: 0, rain: [.07, .06, .04, .01, 0, 0, 0, 0, 0, .01, .04, .07], snow: Z, fog: [.16, .12, .06, .02, 0, 0, 0, 0, .03, .06, .1, .16], storm: Z, dust: [.04, .1, .24, .3, .22, .06, .02, .02, .03, .05, .04, .03] },
  japan: { lat: 35, leaf: 1, rain: [.14, .18, .3, .32, .32, .52, .4, .24, .36, .3, .2, .14], snow: [.12, .12, .03, 0, 0, 0, 0, 0, 0, 0, 0, .05], fog: [.03, .03, .05, .05, .03, .03, .02, .02, .04, .06, .06, .04], storm: [0, 0, .02, .03, .03, .05, .1, .16, .18, .08, .02, 0], dust: Z },
};
const KIND = { // stop: 作業を中止する / cloud: 雲量 / fog: 霞みの倍率 / wet: 地面の濡れ / name: 表示
  clear: { cloud: .12, name: '晴れ' }, cloudy: { cloud: .68, name: '曇り' }, drizzle: { cloud: .82, rain: .35, fog: 1.7, wet: .6, name: '小雨' }, rain: { cloud: .95, rain: .8, fog: 1.9, wet: 1, stop: 1, short: '雨', name: '本降りの雨' },
  storm: { cloud: 1, rain: 1, fog: 2.3, wet: 1, stop: 1, short: '嵐', name: '嵐' }, snow: { cloud: .9, snow: 1, fog: 1.9, stop: 1, short: '雪', name: '雪' }, fog: { cloud: .6, fog: 3, name: '霧' }, dust: { cloud: .3, dust: 1, fog: 3.2, stop: 1, short: '砂嵐', name: '砂嵐' },
};
const solar = (lat, doy, h) => { // 高度と、南を 0・西を正とする方位
  const d = -23.44 * RAD * Math.cos((doy + 10) / 365 * 2 * Math.PI), p = lat * RAD, a = (h - 12) * 15 * RAD, s = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(a);
  return [Math.asin(s), Math.atan2(Math.sin(a), Math.cos(a) * Math.sin(p) - Math.tan(d) * Math.cos(p))];
};

export class Sky {
  constructor(plan) {
    const M = plan.meta, id = M.climate || { egypt: 'egypt', jp: 'japan', modern: 'japan' }[M.era] || 'north';
    this.c = CLIMATE[id]; this.m = M; this.begin = START[M.month - 1]; this.days = []; this.offs = []; this.seed = M.seed || 1; this.s0 = 0;
    this.day(0); this.s0 = this.days[0].win[0][0] - 240; for (const w of this.days[0].win) { w[0] -= this.s0; w[1] -= this.s0; } // t=0 は初日の朝
    const s = M.env.sun, l = Math.hypot(s[0], s[2]); this.south = M.south || [s[0] / l, s[2] / l];
  }
  // 乾燥・越冬で t から to まで現場を閉じる
  shut(t, to, name) {
    const k = Math.floor((t + this.s0) / DAY); this.day(Math.floor((to + this.s0) / DAY)); for (const d of this.days.slice(k)) { d.win = d.win.flatMap(([a, b]) => [[a, Math.min(b, t)], [Math.max(a, to), b]]).filter(([a, b]) => b - a > 60); d.shut = name; }
  }
  // 着工から k 日目
  day(k) {
    while (this.days.length <= k) {
      const i = this.days.length, prev = this.days[i - 1], doy = (this.begin + i) % 365, mo = month(doy), r = n => rand(this.seed * 31 + i, n, 7), C = this.c;
      const ha = Math.acos(clamp(-Math.tan(C.lat * RAD) * Math.tan(-23.44 * RAD * Math.cos((doy + 10) / 365 * 2 * Math.PI)), -1, 1)) / RAD / 15, up = 12 - ha, dn = 12 + ha;
      let q = r(1), kind = null; if (i) for (const [n, l, f] of [['snow', C.snow, 1], ['storm', C.storm, .5], ['dust', C.dust, .35], ['fog', C.fog, 1], ['rain', C.rain, 1]]) { if (q < l[mo] * f) { kind = n; break; } q -= l[mo] * f; }
      const base = r(2) < (kind ? .5 : .3) ? 'cloudy' : 'clear', seg = []; let a = 0, b = 0;
      if (kind === 'rain' && r(3) < .45) kind = 'drizzle';
      if (kind === 'fog') { a = 3; b = up + 2.5 + r(4) * 2; } else if (kind) { a = up + r(4) * (dn - up - 1); b = a + { rain: 2 + r(5) * 3, drizzle: 2 + r(5) * 5, storm: 2.5 + r(5) * 3, snow: 3 + r(5) * 4, dust: 2.5 + r(5) * 3 }[kind]; }
      if (kind) seg.push({ a: a * H, b: Math.min(22.5, b) * H, kind });
      const W = this.m.era === 'modern' ? [8, 17] : [Math.max(5, up + .4), Math.min(18.8, dn - .5)]; let win = [[W[0], 12], [13, W[1]]].map(w => w.map(v => v * H));
      for (const s of seg) if (KIND[s.kind].stop) win = win.flatMap(([x, y]) => [[x, Math.min(y, s.a - 300)], [Math.max(x, s.b + 900), y]]).filter(([x, y]) => y - x > 1800);
      // 積雪は翌日へ残り、少しずつ解ける
      this.days.push({ k: i, doy, mo, up, dn, base, seg, was: prev ? prev.base : base, lie: prev ? (prev.lie * .65 + (prev.seg[0]?.kind === 'snow' ? .7 : 0)) * (C.snow[mo] > .03 ? 1 : .3) : 0, win: win.map(w => w.map(v => v + i * DAY - this.s0)) });
    }
    return this.days[k];
  }
  // 日程の日 (小数) → その日の作業時間の中の時刻
  clock(v) { let k = Math.floor(v), d = this.day(k), f = v - k; while (!d.win.length) { d = this.day(++k); f = 0; } let s = d.win.reduce((q, w) => q + w[1] - w[0], 0) * f; for (const [a, b] of d.win) { if (s <= b - a) return a + s; s -= b - a; } return d.win.at(-1)[1]; }
  // len 秒かかる仕事を、s 以降で時間内に終えられる最初の時刻
  fit(s, len) {
    for (let k = Math.max(0, Math.floor((s + this.s0) / DAY)), n = 0; n < 400; k++, n++) for (const [a, b] of this.day(k).win) { const v = Math.max(s, a); if (v + len <= b) return v; }
    return s;
  }
  close(total) { // 休止時間の一覧。short: 昼休み (現場に残る)
    const k1 = Math.floor((total + this.s0) / DAY); this.day(k1 + 1); const w = this.days.slice(0, k1 + 2).flatMap(d => d.win); this.wins = w; this.offs = []; this.cum = [0];
    for (let i = 0; i < w.length; i++) { this.cum.push(this.cum[i] + w[i][1] - w[i][0]); const a = i ? w[i - 1][1] : -DAY, b = w[i][0]; this.offs.push({ a, b, short: b - a < 1.2 * H, shut: b - a > 1.5 * DAY ? this.days[Math.floor((a + this.s0) / DAY) + 1].shut : undefined, night: Math.floor((a + this.s0) / DAY) !== Math.floor((b + this.s0) / DAY) }); }
    const o = this.offs.find(o => total + 400 < o.b && total + 400 > o.a); if (!o) { const j = this.offs.findIndex(o => o.a > total); this.offs.splice(j, this.offs.length, { a: total + 900, b: total + DAY * 9, night: true }); }
  }
  off(t) { let lo = 0, hi = this.offs.length; while (lo < hi) { const m = (lo + hi) >> 1; this.offs[m].b <= t ? lo = m + 1 : hi = m; } const o = this.offs[lo]; return o && t >= o.a ? o : null; }
  // t を含む作業時間帯 [始, 終]
  shift(t) { const w = this.wins; let lo = 0, hi = w.length; while (lo < hi) { const m = (lo + hi) >> 1; w[m][1] <= t ? lo = m + 1 : hi = m; } return w[lo] && t >= w[lo][0] ? w[lo] : null; }
  worked(t) { const w = this.wins; let lo = 0, hi = w.length; while (lo < hi) { const m = (lo + hi) >> 1; w[m][1] <= t ? lo = m + 1 : hi = m; } return this.cum[lo] + (w[lo] ? Math.max(0, t - w[lo][0]) : 0); }
  when(t) { const s = t + this.s0, k = clamp(Math.floor(s / DAY), 0, this.days.length - 1); return { d: this.days[k], s: s - k * DAY }; }
  // 表示用の文字
  text(t) {
    const { d, s } = this.when(t), g = d.seg.find(g => s >= g.a && s < g.b), o = this.off(t), hh = Math.floor(s / H), mm = Math.floor(s % H / 60), name = KIND[g ? g.kind : d.base].name;
    if (o?.shut) return { date: `${d.mo + 1}月${d.doy - START[d.mo] + 1}日`, time: `${hh}:${String(mm).padStart(2, '0')}`, sky: name, state: `${o.shut}のため休工` };
    const dark = s < d.up * H || s > d.dn * H, stop = g && KIND[g.kind].stop, near = d.seg.find(g => KIND[g.kind].stop && s > g.a - 400 && s < g.b + 1000);
    return { date: `${d.mo + 1}月${d.doy - START[d.mo] + 1}日`, time: `${hh}:${String(mm).padStart(2, '0')}`, sky: dark && name === '晴れ' ? '晴れた夜' : name, state: !o ? '作業中' : o.short && !near ? '昼休み' : near || stop ? `${KIND[(near || g).kind].short}で作業中止` : s < d.up * H + 7200 && s < 9 * H ? '始業前' : '作業終了' };
  }
  // 描画用の光と空気
  // steady: 一日が数秒より短い倍率では、明滅を避けて昼の光と季節だけを映す
  air(t, steady) {
    const q0 = this.when(t), d = q0.d, s = steady ? 10.5 * H : q0.s, h = s / H, env = this.m.env, [alt, az] = solar(this.c.lat, d.doy, h), A = alt / RAD;
    const w = { cloud: 0, rain: 0, snow: 0, fog: 1, wet: 0, dust: 0 }, K = KIND[d.base]; w.cloud = steady ? .3 : mix(KIND[d.was].cloud, K.cloud, ease(0, 3 * H, s)); const at = l => { const v = (d.doy + q0.s / DAY) / 365 * 12 - .5, i = Math.floor(v); return mix(l[(i + 12) % 12], l[(i + 1) % 12], v - i); }; let cover = steady ? clamp(at(this.c.snow) * 2.6, 0, .75) : Math.min(1, d.lie);
    for (const g of steady ? [] : d.seg) { const q = KIND[g.kind], f = ease(g.a - 1200, g.a, s) * (1 - ease(g.b - 900, g.b + 900, s)), late = ease(g.a, g.a + 1800, s) * (1 - ease(g.b, g.b + 9000, s)); w.cloud = mix(w.cloud, q.cloud, ease(g.a - 5400, g.a, s) * (1 - ease(g.b, g.b + 5400, s))); w.rain += (q.rain || 0) * f; w.snow += (q.snow || 0) * f; w.dust += (q.dust || 0) * f; w.fog += ((q.fog || 1) - 1) * f; w.wet += (q.wet || 0) * late; if (q.snow) cover = Math.max(cover, ease(g.a, g.a + 7200, s)); }
    const key = (l) => { let i = 1; while (i < l.length - 1 && A > l[i][0]) i++; const [a, u] = l[i - 1], [b, v] = l[i]; return mix3(u, v, clamp((A - a) / (b - a), 0, 1)); };
    let lo = key([[-14, [.016, .024, .055]], [-6, [.15, .13, .21]], [-1, [.8, .4, .24]], [6, [.86, .68, .5]], [20, env.skyLo]]), hi = key([[-14, [.005, .009, .026]], [-6, [.03, .05, .15]], [-1, [.1, .17, .37]], [6, [.15, .29, .54]], [20, env.skyHi]]), amb = key([[-14, [.05, .066, .11]], [-6, [.06, .07, .12]], [0, [.1, .1, .12]], [15, [.12, .12, .12]]]);
    const day = ease(-7, 14, A), gnd = mix3([.035, .042, .065], [.26, .22, .17], ease(-7, 10, A)), sun = A > -4.5, c = w.cloud;
    let col = sun ? mul3(key([[-1, [1, .36, .13]], [8, [1, .7, .42]], [28, [1, .89, .71]]]), 1.72 * ease(-1.5, 9, A)) : mul3([.5, .66, 1], .27 * ease(-4.5, -10, A)), glow = sun ? mul3([1, .78, .5], ease(-6, 1, A)) : mul3([.55, .62, .72], .75 * ease(-4.5, -10, A));
    const grey = mix3([.022, .026, .038], [.56, .6, .65], day), cc = mix3(mix3([.03, .035, .05], [1.02, .99, .95], day), mix3(grey, grey, 1), ease(.4, 1, c)), warm = A > -6 && A < 10 ? (1 - Math.abs(A - 2) / 8) * (1 - c) : 0;
    const oc = ease(.35, 1, c); lo = mix3(lo, mul3(grey, 1.08), oc); hi = mix3(hi, mul3(grey, .82), oc); amb = mix3(amb, mul3([.2, .21, .22], day * .6 + .25), oc * .6); col = mul3(col, 1 - .94 * oc); glow = mul3(glow, 1 - oc);
    if (w.dust) { const q = mix3([.03, .02, .01], [.66, .44, .22], day); lo = mix3(lo, q, w.dust * .95); hi = mix3(hi, mul3(q, .8), w.dust * .9); col = mul3(col, 1 - w.dust * .75); glow = mul3(glow, 1 - w.dust * .8); }
    if (w.fog > 1 && !w.dust) { const f = clamp((w.fog - 1) / 2, 0, 1); hi = mix3(hi, grey, f * .7); lo = mix3(lo, grey, f * .8); col = mul3(col, 1 - f * .6); }
    // 光の向き。夜は月明かり。
    const ea = sun ? Math.max(alt, 4 * RAD) : 42 * RAD, aa = sun ? az : (h > 12 ? h - 24 : h) * 15 * RAD * .7, S = this.south, west = [-S[1], S[0]], dir = [Math.cos(ea) * (S[0] * Math.cos(aa) + west[0] * Math.sin(aa)), Math.sin(ea), Math.cos(ea) * (S[1] * Math.cos(aa) + west[1] * Math.sin(aa))];
    const y = d.doy / 30.42, L = this.c.leaf, bump = (c, r) => ease(r, 0, Math.min(Math.abs(y - c), 12 - Math.abs(y - c))), win = Math.min(1, bump(0, 3.2) * 1.6), aut = bump(10.4, 1.6), spr = bump(3.8, 1.5);
    const leaf = win > aut ? [.15, .11, .075, win * .85 * L] : aut > spr ? [.46, .17, .035, aut * .85 * L] : [.22, .36, .07, spr * .3 * L];
    const grass = win > aut ? [.23, .185, .1, win * .6 * L] : aut > spr ? [.26, .2, .08, aut * .4 * L] : [.14, .25, .05, spr * .16 * L];
    return { ...w, dir, col, glow, lo, hi, amb, gnd, cc: mix3(cc, [1, .55, .36], clamp(warm, 0, 1) * .7 * day * 1.4 > 1 ? 1 : clamp(warm, 0, 1) * .7), night: ease(-1, -7, A), stars: ease(-6, -14, A) * (1 - oc), cover, leaf, grass, bare: win * .5 * L };
  }
}
