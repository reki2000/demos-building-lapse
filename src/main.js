import { Renderer } from './engine/gl.js';
import { Actors } from './engine/actors.js';
import { clamp } from './engine/geom.js';
import { Bgm } from './engine/bgm.js';
import { MUSIC } from './music.js';
const LIST = [['tower', '石の塔'], ['house', '木骨造住宅'], ['mill', '水車小屋'], ['cathedral', 'ゴシック大聖堂'], ['pyramid', '大ピラミッド'], ['colosseum', 'コロッセウム'], ['castle', '天守'], ['pagoda', '五重塔'], ['parthenon', 'パルテノン神殿'], ['aqueduct', '水道橋'], ['eiffel', 'エッフェル塔'], ['skyscraper', '超高層ビル']];
// 1× は人が実際に歩き、運ぶ速さ
const SPEEDS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576, 2097152, 4194304, 8388608], DAY = 86400;
const label = v => v < 256 ? `${v}×` : `${v.toLocaleString()}×（${v <= DAY / 90 ? `1日${Math.round(DAY / v / 60)}分` : v < DAY ? `1日${(DAY / v).toFixed(DAY / v < 10 ? 1 : 0)}秒` : `1秒${v < DAY * 10 ? (v / DAY).toFixed(1) : Math.round(v / DAY)}日`}）`;
const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let R, plan, actors, kind, t = 0, playing = true, speed = 4, follow = -1, cam, cut = false, spin = !still, tags = true, labels = [], idle = 0, loadId = 0, slow = 0, clock = 0, hush = true;
const HUSH = 1024, LONG = 262144, STEADY = 20000; // 無人の夜／乾燥・越冬の休工を送る速さと、昼夜の明滅をやめて昼の姿で映す速さ
const fail = m => { $('msg').hidden = false; $('msg').textContent = m; };

try { R = new Renderer($('world')); } catch (e) { console.error(e); fail(e.message === 'WebGL2' ? 'このデモの表示にはWebGL2が必要です。ブラウザのハードウェアアクセラレーションを有効にして再読み込みしてください。' : '3D表示を初期化できませんでした: ' + e.message); }

for (const [id, name] of LIST) { const b = document.createElement('button'); b.textContent = name; b.dataset.id = id; b.onclick = () => { location.hash = id; }; $('tabs').append(b); }
const press = (id, v) => $(id).setAttribute('aria-pressed', v);
const home = () => { const c = plan.meta.cam; cam = { ...c, target: c.target.slice() }; follow = -1; press('follow', false); };
async function load(id) {
  const me = ++loadId; kind = id; bgm.cue(id); tune(); $('msg').hidden = false; $('msg').textContent = '読み込み中';
  for (const b of $('tabs').children) { const on = b.dataset.id === id; b.setAttribute('aria-current', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  try {
    const m = await import(`./buildings/${id}.js`); await new Promise(r => setTimeout(r, 20)); if (me !== loadId) return;
    follow = -1; plan = m.default(); R.load(plan); actors = new Actors(plan); t = 0; home(); setPlay(true);
    $('name').textContent = plan.meta.name; $('sub').textContent = plan.meta.sub; $('spec').textContent = plan.meta.spec; document.title = `${plan.meta.name} — Construct`;
    $('labels').replaceChildren(...(labels = plan.places.map(p => { const s = document.createElement('span'); s.textContent = p.name; s.p = p; return s; })));
    gantt(); $('msg').hidden = true; ui(true);
  } catch (e) { console.error(e); if (me === loadId) fail('この建物を読み込めませんでした: ' + e.message); }
}
function gantt() {
  $('gantt').replaceChildren(...plan.phases.map(p => { const b = document.createElement('button'), s = document.createElement('span'), u = document.createElement('u'), i = document.createElement('i'); s.textContent = p.name; i.style.left = p.t0 / plan.total * 100 + '%'; i.style.width = p.dur / plan.total * 100 + '%'; u.append(i); b.append(s, u); b.title = p.note; b.onclick = () => seek(p.t0 + p.dur * .02); return b; }));
  const c = $('strip'), w = c.width = Math.max(200, c.clientWidth * 2), h = c.height = 40, g = c.getContext('2d'), lanes = []; g.clearRect(0, 0, w, h);
  plan.phases.forEach((p, i) => { let l = lanes.findIndex(e => e <= p.t0 + 1e-6); if (l < 0) l = lanes.length; lanes[l] = p.t1; p.lane = l; p.col = i % 2; });
  g.fillStyle = '#2b3335'; if (w / plan.sky.days.length > 6) for (const [a, b] of plan.sky.wins) g.fillRect(a / plan.total * w, 0, Math.max(1, (b - a) / plan.total * w), h); // 作業時間帯
  const n = Math.max(3, lanes.length); plan.phases.forEach(p => { g.fillStyle = p.fixed ? '#4d5657' : p.col ? '#9a8455' : '#6f8286'; g.fillRect(p.t0 / plan.total * w, p.lane * h / n, Math.max(2, p.dur / plan.total * w - 2), h / n - 3); });
}
const span = d => { const y = Math.floor(d / 365), m = Math.min(11, Math.floor(d % 365 / 30.42)), dd = Math.floor(d % 365 - m * 30.42); return y ? `${y}年${m}か月${dd}日` : m ? `${m}か月${dd}日` : `${dd}日`; };
let lastUi = 0;
function ui(force) {
  const now = performance.now(); if (!plan || !force && now - lastUi < 120) return; lastUi = now;
  const act = plan.active(t), end = t >= plan.total - 1e-6, pct = t / plan.total * 100;
  $('date').textContent = end ? `竣工 · 工期 ${span(plan.sky.when(plan.total).d.k + 1)}` : `着工から ${span(plan.sky.when(t).d.k + 1)}`;
  const k = plan.sky.text(t); const st = steady(); $('hour').textContent = st ? k.date : `${k.date} ${k.time}`; $('sky').textContent = st ? '昼の姿で表示' : k.sky; $('shift').textContent = end || st && !k.state.endsWith('休工') ? '' : k.state + (skipping() ? '（早送り中）' : '');
  const rows = act.map(p => [p.name, Math.floor(p.fixed && !p.at ? (t - p.t0) / p.dur * 100 : (plan.sky.worked(t) - plan.sky.worked(p.t0)) / Math.max(1, plan.sky.worked(p.t1) - plan.sky.worked(p.t0)) * 100) + '%', p.note]); if (end) rows.push([plan.meta.done || '全工程が完了', '', '']);
  $('active').replaceChildren(...rows.map(([a, b, c], i, l) => { const li = document.createElement('li'), h = document.createElement('b'), s = document.createElement('i'); h.append(a, s); s.textContent = b; li.append(h); if (c && (l.length < 3 || i === 0)) { const q = document.createElement('span'); q.textContent = c; li.append(q); } return li; }));
  if (document.activeElement !== $('seek') || !drag.seek) $('seek').value = pct * 100; $('pct').textContent = pct.toFixed(1) + '%';
  $('crew').textContent = actors.n; $('stat').textContent = `${plan.done(t).toLocaleString()} / ${plan.events.length.toLocaleString()} 部材 · 運搬 ${actors.count.carry || 0}人・取付 ${actors.count.work || 0}人・加工 ${actors.count.prep || 0}人 · 全工程 ${dur(eta())}`;
  $('play').textContent = end ? 'もう一度' : playing ? '一時停止' : '再生';
  if (!$('gantt').hidden) [...$('gantt').children].forEach((b, i) => { const p = plan.phases[i]; b.className = t >= p.t1 ? 'done' : t >= p.t0 ? 'on' : ''; });
}
const eta = () => { const w = plan.sky.worked(plan.total), l = plan.sky.offs.reduce((s, o) => s + (o.shut ? o.b - o.a : 0), 0); return w / speed + (plan.total - w - l) / (hush ? Math.max(speed, HUSH) : speed) + l / (hush ? Math.max(speed, LONG) : speed); };
// 全員が引き上げているあいだ
const empty = () => { const o = plan.sky.off(t); return !!o && !o.short && o.b - t > 300 && t < plan.total && !actors.where.some(Boolean); }, send = () => plan.sky.off(t)?.shut ? LONG : HUSH, skipping = () => hush && playing && speed < send() && empty(), pace = () => skipping() ? send() : speed, steady = () => playing && t < plan.total && pace() > STEADY;
const dur = s => s < 90 ? `約${Math.round(s)}秒` : s < 5400 ? `約${Math.round(s / 60)}分` : `約${(s / 3600).toFixed(s < 36000 ? 1 : 0)}時間`;
function setPlay(v) { playing = v; ui(true); }
function seek(v) { t = clamp(v, 0, plan.total); ui(true); }
function crew(d) { const b = plan.meta.crew, n = clamp(actors.n + d * Math.max(1, Math.round(b / 6)), Math.max(1, Math.round(b / 3)), b * 2); if (n === actors.n) return; const f = t / plan.total; plan.workers = n; plan.schedule(Math.pow(b / n, .75)); R.retime(); t = f * plan.total; gantt(); ui(true); }

const drag = { p: new Map(), seek: false };
const cv = $('world');
// 平行移動。指やカーソルの下の地面が、そのままついてくる量だけ動かす。
let grab = false; const keys = new Set();
function pan(x, y) {
  if (follow >= 0) { follow = -1; press('follow', false); } if (spin) press('spin', spin = false); idle = 0;
  const w = cv.clientWidth, h = cv.clientHeight, s = cam.dist * Math.max(1, 1.25 * h / w) * 2 * Math.tan((cam.fov || .6) / 2) / h, c = Math.cos(cam.yaw), d = Math.sin(cam.yaw), v = y / Math.max(.28, Math.sin(cam.pitch)), L = plan.meta.size * 1.6;
  cam.target[0] = clamp(cam.target[0] - (x * c + v * d) * s, -L, L); cam.target[2] = clamp(cam.target[2] - (-x * d + v * c) * s, -L, L);
}
// 矢印・WASDで移動、Q/Eで上下
const MOVE = { ArrowLeft: [1, 0], KeyA: [1, 0], ArrowRight: [-1, 0], KeyD: [-1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], KeyE: [0, 0, 1], KeyQ: [0, 0, -1] };
function glide(dt) { for (const k of keys) { const [x, y, z] = MOVE[k], v = cv.clientHeight * .7 * dt; if (z) { pan(0, 0); cam.target[1] = clamp(cam.target[1] + z * cam.dist * .4 * dt, 0, plan.meta.height); } else pan(x * v, y * v * Math.max(.28, Math.sin(cam.pitch))); } }
addEventListener('keydown', e => { if (!cam || !MOVE[e.code] || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT)$/.test(document.activeElement?.tagName)) return; e.preventDefault(); keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); drag.p.set(e.pointerId, [e.clientX, e.clientY]); idle = 0; });
cv.addEventListener('pointermove', e => {
  const q = drag.p.get(e.pointerId); if (!q || !cam) return; const n = [e.clientX, e.clientY], dx = n[0] - q[0], dy = n[1] - q[1]; idle = 0;
  if (drag.p.size === 2) { const o = [...drag.p].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(q[0] - o[0], q[1] - o[1]), b = Math.hypot(n[0] - o[0], n[1] - o[1]); if (a > 5 && b > 5) zoom(a / b); pan(dx / 2, dy / 2); }
  else if (grab || e.shiftKey || e.buttons & 6) pan(dx, dy); else { cam.yaw -= dx * .006; cam.pitch = clamp(cam.pitch + dy * .005, .03, 1.5); }
  drag.p.set(e.pointerId, n);
});
for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, e => drag.p.delete(e.pointerId));
cv.addEventListener('contextmenu', e => e.preventDefault());
const zoom = f => { const c = plan.meta.cam.dist; cam.dist = clamp(cam.dist * f, Math.max(6, c * .06), c * 2.2); idle = 0; };
cv.addEventListener('wheel', e => { e.preventDefault(); if (cam) zoom(Math.exp(e.deltaY * (e.deltaMode ? .03 : .0012))); }, { passive: false });
$('seek').oninput = e => { drag.seek = true; seek(e.target.value / 10000 * plan.total); }; $('seek').onchange = () => { drag.seek = false; };
const toggle = () => { if (!plan) return; if (t >= plan.total) { t = 0; setPlay(true); } else setPlay(!playing); };
$('play').onclick = toggle; $('reset').onclick = () => { seek(0); setPlay(true); };
$('next').onclick = () => { const s = plan.phases.map(p => p.t0).filter(v => v > t + 1e-3); seek(s.length ? Math.min(...s) + plan.total * 1e-5 : plan.total); };
$('prev').onclick = () => { const s = plan.phases.map(p => p.t0).filter(v => v < t - plan.total * .008); seek(s.length ? Math.max(...s) + plan.total * 1e-5 : 0); };
$('speed').append(...SPEEDS.map(v => new Option(label(v), v, v === speed, v === speed))); $('speed').onchange = e => { speed = +e.target.value; ui(true); }; $('plus').onclick = () => crew(1); $('minus').onclick = () => crew(-1);
$('cut').onclick = () => press('cut', cut = !cut); $('spin').onclick = () => press('spin', spin = !spin); $('tags').onclick = () => { press('tags', tags = !tags); $('labels').hidden = !tags; }; $('home').onclick = home; $('grab').onclick = () => { press('grab', grab = !grab); cv.classList.toggle('grab', grab); }; press('spin', spin);
$('hush').onclick = () => { press('hush', hush = !hush); ui(true); };
$('chart').onclick = () => { const h = $('gantt').hidden = !$('gantt').hidden; $('chart').setAttribute('aria-expanded', !h); ui(true); };
// 曲。ブラウザの決まりで、最初の操作があるまで音は出ない
const saved = k => { try { return localStorage.getItem(k); } catch { return null; } }, save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* 保存できない環境 */ } };
const vol0 = saved('bgm-volume'), bgm = new Bgm(saved('bgm') !== 'off', clamp(vol0 === null || isNaN(+vol0) ? .6 : +vol0, 0, 1), () => tune());
function tune() { const m = MUSIC[kind]; press('bgm', bgm.sounding); if (m) $('bgm').title = `「${m.title}」${m.style}`; }
$('volume').value = bgm.vol * 100; $('volume').oninput = e => { bgm.volume(e.target.value / 100); save('bgm-volume', bgm.vol); };
$('bgm').onclick = () => { if (bgm.sounding) { bgm.stop(); save('bgm', 'off'); } else { bgm.on = true; save('bgm', 'on'); bgm.start(); } };
for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, e => { if (bgm.on && !bgm.sounding && !e.target.closest?.('#bgm')) bgm.start(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => bgm.hide(document.hidden));
const app = $('app'), fs = () => document.fullscreenElement || document.webkitFullscreenElement;
$('full').onclick = async () => { try { fs() ? await (document.exitFullscreen || document.webkitExitFullscreen).call(document) : await (app.requestFullscreen || app.webkitRequestFullscreen).call(app); } catch { $('full').title = 'このブラウザでは全画面表示を使えません'; } };
for (const k of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(k, () => { $('full').textContent = fs() ? '全画面を終了' : '全画面'; });
addEventListener('keydown', e => { if (e.code === 'Space' && !/^(INPUT|SELECT|BUTTON)$/.test(document.activeElement?.tagName)) { e.preventDefault(); toggle(); } });
addEventListener('resize', () => plan && gantt());
const route = () => { const id = location.hash.slice(1); if (id !== kind) load(LIST.some(q => q[0] === id) ? id : 'cathedral'); };
addEventListener('hashchange', route);

// 荷を運んでいる人を一人選び、カメラで追う
function pick() { const l = actors.where.map((w, i) => w && w.state === 'carry' ? i : -1).filter(i => i >= 0), a = l.length ? l : actors.where.map((w, i) => w && w.state !== 'wait' ? i : -1).filter(i => i >= 0); return a.length ? a[Math.floor(Math.random() * a.length)] : actors.where.findIndex(Boolean); }
$('follow').onclick = () => { if (follow >= 0) return home(); follow = pick(); if (follow < 0) return; const w = actors.where[follow]; cam.target = [w.x, w.y + 1.2, w.z]; cam.dist = 13; cam.pitch = .3; press('follow', true); };
const WHAT = { carry: '運搬中', walk: '移動中', work: '作業中', wait: '待機中', prep: '下ごしらえ中' };
function chase(dt) {
  const w = follow >= 0 && actors.where[follow]; $('who').hidden = !w; if (!w) return; const g = [w.x, w.y + 1.2, w.z], d = Math.hypot(...g.map((v, i) => v - cam.target[i])), f = d > 25 ? 1 : 1 - Math.exp(-dt * (4 + speed)); cam.target = d < .01 ? g : cam.target.map((v, i) => v + (g[i] - v) * f);
  $('who').textContent = WHAT[w.state] + (w.tr ? `：${w.tr.p.name}` : w.state === 'carry' ? '：小運搬' : ''); const q = [w.x, w.y + 2.1, w.z]; R.camera(cam); const s = R.project(q); $('who').style.transform = `translate(${s[0] * cv.clientWidth}px,${s[1] * cv.clientHeight}px) translate(-50%,-100%)`;
}
let last = 0;
// 高倍率では、直近の一日の働く姿を2.5秒ずつ映す。建物だけが先へ進む。
const held = { k: -1, s: 0 };
function staged(dt) {
  if (!steady()) { held.k = -1; return t; } const k = Math.max(0, plan.sky.when(t).d.k - 1); held.s += dt; if (held.k < 0 || held.s > 2.5 || k < held.k) { held.k = k; held.s = 0; }
  const w = plan.sky.days[held.k].win[0]; return w ? Math.min(t, w[0] + 2400 + held.s * 12) : t;
}
// 一時停止中に何も変わらなければ描き直さない
let shown = '';
const still_ = () => { const k = playing || t < plan.total === false ? '' : [t, cut, tags, follow, R.quality, cv.clientWidth, cv.clientHeight, plan.workers, kind, cam.yaw, cam.pitch, cam.dist, ...cam.target].join(); if (k && k === shown) return true; shown = k; return false; };
function draw(dt) {
  const st = steady(); R.dyn.reset(); plan.sky.air_ = plan.sky.air(t, st); actors.step(staged(dt), dt, R.dyn); clock += dt; const c = plan.meta.cut, side = (c[0] ? Math.cos(cam.yaw) : Math.sin(cam.yaw)) < 0 ? -1 : 1; // カメラ側を切り取る
  chase(dt);
  R.render({ t, air: plan.sky.air_, clock: actors.clock, cam, cut: cut ? [c[0] ? 0 : side, 0, c[0] ? side : 0, side * (c[2] || 0)] : null, people: actors.data, np: actors.np });
  if (tags) for (const s of labels) { const q = R.project([s.p.x, s.p.y || 4.5, s.p.z]); const on = q[2] > 0 && q[0] > 0 && q[0] < 1 && q[1] > 0 && q[1] < 1; s.style.display = on ? '' : 'none'; if (on) s.style.transform = `translate(${q[0] * cv.clientWidth}px,${q[1] * cv.clientHeight}px) translate(-50%,-100%)`; }
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; if (!plan || !$('msg').hidden || R.gl.isContextLost()) return; const dt = Math.min(.25, raw);
  if (playing && t < plan.total) { const o = skipping() ? plan.sky.off(t) : null; t = Math.min(plan.total, o ? Math.max(t, o.b - 299) : 1e15, t + dt * pace()); if (t >= plan.total) ui(true); }
  glide(dt); idle += dt; if (spin && idle > 2.5) cam.yaw += dt * .035 * Math.min(1, idle - 2.5);
  // 重い端末では内部解像度を下げる
  slow = slow * .95 + (raw > .034 ? 1 : 0) * .05; if (slow > .8 && R.quality > .5 && !window.__fixed) { R.quality = Math.max(.5, R.quality * .85); slow = 0; }
  if (still_()) return; draw(playing || t >= plan.total ? dt : 0); ui();
}
window.__construct = { get plan() { return plan; }, get t() { return t; }, get cam() { return cam; }, get actors() { return actors; }, bgm, seek: f => seek(f * plan.total), play: setPlay, draw, set spin(v) { spin = v; }, setCut(v) { cut = v; press('cut', v); } };
if (R) { R.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('GPUとの接続が切れました。再読み込みしてください。'); }); route(); requestAnimationFrame(frame); }
