// 全建物に曲があり、譜面の拍数と音名が正しいかを検査
import { readdirSync } from 'node:fs';
import { MUSIC } from '../src/music.js';
import { score } from '../src/engine/bgm.js';
let bad = 0; const ids = readdirSync(new URL('../src/buildings/', import.meta.url)).map(f => f.slice(0, -3)).filter(f => f !== 'common');
for (const id of ids) try { if (!MUSIC[id]) throw new Error('曲がない'); const used = new Set(MUSIC[id].form.join(' ').split(' ')); for (const k in MUSIC[id].parts) if (!used.has(k)) throw new Error('使われないパート: ' + k); const s = score(id); console.log(`OK ${id}: ${MUSIC[id].title}, 一巡 ${Math.round(s.len)}秒, ${s.ev.length}音`); } catch (e) { bad++; console.log(`NG ${id}: ${e.message}`); }
process.exit(bad ? 1 : 0);
