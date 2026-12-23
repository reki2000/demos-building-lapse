// 施工計画の整合性検査: 任意の時点で、すべての部材が地盤からつながって支えられているか。
import { readdirSync } from 'node:fs';
import { EVER } from '../src/engine/plan.js';
const only = process.argv.slice(2), names = only.length ? only : readdirSync(new URL('../src/buildings', import.meta.url)).filter(f => f !== 'common.js').map(f => f.replace('.js', ''));
let bad = 0;
for (const n of names) {
  const p = (await import(`../src/buildings/${n}.js`)).default(), E = p.els, pad = .06, cell = p.meta.size / 24, grid = new Map(), errs = [];
  for (let i = 0; i < p.mesh.nv * 3; i++) if (!Number.isFinite(p.mesh.pos[i])) { errs.push('NaN vertex'); break; }
  if (Math.max(...E.map(e => Math.max(Math.abs(e.lo[0]), e.hi[0], Math.abs(e.lo[2]), e.hi[2])).filter(Number.isFinite)) > p.meta.size * 14) errs.push('out of range');
  const nb = E.map(() => []);
  E.forEach((e, i) => { const seen = new Set(); for (let x = Math.floor((e.lo[0] - pad) / cell); x <= Math.floor((e.hi[0] + pad) / cell); x++) for (let z = Math.floor((e.lo[2] - pad) / cell); z <= Math.floor((e.hi[2] + pad) / cell); z++) for (let y = Math.floor((e.lo[1] - pad) / cell); y <= Math.floor((e.hi[1] + pad) / cell); y++) { const k = x * 1e8 + z * 1e4 + y, l = grid.get(k) || grid.set(k, []).get(k); for (const j of l) if (!seen.has(j)) { seen.add(j); const f = E[j]; if ([0, 1, 2].every(a => e.lo[a] - pad < f.hi[a] && f.lo[a] - pad < e.hi[a])) { nb[i].push(j); nb[j].push(i); } } l.push(i); } });
  const report = new Map(), S = 160;
  for (let s = 0; s <= S; s++) {
    const t = p.events[Math.floor((p.events.length - 1) * s / S)] + .01, on = E.map(e => t >= e.t0 && t < e.tr), ok = new Uint8Array(E.length), q = [];
    E.forEach((e, i) => { if (on[i] && (e.anchor || e.lo[1] < .06 && !p.inPit((e.lo[0] + e.hi[0]) / 2, (e.lo[2] + e.hi[2]) / 2))) { ok[i] = 1; q.push(i); } });
    while (q.length) for (const j of nb[q.pop()]) if (on[j] && !ok[j]) { ok[j] = 1; q.push(j); }
    E.forEach((e, i) => { if (on[i] && !ok[i]) { const k = `${e.ph?.id}${e.rm ? '→' + e.rm : ''}${e.tag ? ' ' + e.tag : ''}`; const r = report.get(k) || report.set(k, { n: new Set(), t, at: p.active(t).map(a => a.id).join(), e: [e.lo, e.hi].map(v => v.map(x => +x.toFixed(2))) }).get(k); r.n.add(i); } });
  }
  for (const [k, r] of report) errs.push(`浮いた部材 ${k}: ${r.n.size}個, 初出 ${r.at} ${JSON.stringify(r.e)}`);
  for (const h of [...p.hauls.flatMap(h => h.during), ...p.cranes.flatMap(c => [c.from[0], c.to?.[0], ...(c.serves || [])])]) if (h && !p.byId[h]) errs.push('未定義の工程 ' + h);
  for (const q of p.phases) if (!E.some(e => e.ph === q || e.rm === q.id) && !p.dyns.length && !q.fixed) errs.push('空の工程 ' + q.id);
  for (const w of p.men) for (const j of w.jobs) { const o = j.end < p.total && p.sky.off(j.end - .5) || j.t > 0 && p.sky.off(j.t + .5); if (o) { errs.push(`作業時間外の仕事 ${j.tr.p.id} ${j.t | 0}`); break; } }
  if (p.els.some(e => e.tr < e.t1 && e.tr < EVER)) errs.push('取付前に撤去される部材: ' + [...new Set(p.els.filter(e => e.tr < e.t1).map(e => `${e.ph?.id}→${e.rm}`))]);
  console.log(`${errs.length ? 'NG' : 'OK'} ${n}: 部材 ${E.length}, 工程 ${p.phases.length}, 頂点 ${p.mesh.nv}, 工期 ${(p.workdays / 365).toFixed(2)}年, 竣工まで ${p.sky.when(p.total).d.k + 1}日 (日程 ${Math.round(p.workdays)}日), 作業 ${(p.sky.worked(p.total) / 3600).toFixed(0)}時間`); for (const e of errs) console.log('   ' + e); bad += errs.length;
}
process.exit(bad ? 1 : 0);
