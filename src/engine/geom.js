// ベクトル演算とメッシュ生成。座標は 1 単位 = 1 m、+Y が上。
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]);
export const norm = a => mul(a, 1 / (len(a) || 1));
export const mix = (a, b, f) => a + (b - a) * f;
export const lerp = (a, b, f) => [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)];
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export function rand(a, b = 0, c = 0) {
  let n = Math.imul((a * 8191 + 35) | 0, 73856093) ^ Math.imul((b * 8191 + 29) | 0, 19349663) ^ Math.imul((c * 8191 + 7) | 0, 83492791);
  n = Math.imul(n ^ (n >>> 15), 2246822507); n ^= n >>> 13;
  return (n >>> 0) / 4294967296;
}

export const mat4 = {
  mul(a, b) {
    const r = new Float32Array(16);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
    return r;
  },
  look(eye, to, up = [0, 1, 0]) {
    const f = norm(sub(to, eye)), s = norm(cross(f, up)), u = cross(s, f);
    return new Float32Array([s[0], u[0], -f[0], 0, s[1], u[1], -f[1], 0, s[2], u[2], -f[2], 0, -dot(s, eye), -dot(u, eye), dot(f, eye), 1]);
  },
  persp(fovy, asp, n, f) {
    const t = 1 / Math.tan(fovy / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  ortho(r, t, n, f) {
    return new Float32Array([1 / r, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]);
  },
};

// 材質 ID はフラグメントシェーダの分岐と対応する。
export const MAT = {
  plain: [0, '#999999'], ashlar: [1, '#cdbfa4'], rubble: [2, '#a59a88'], wood: [3, '#9a7148'], plaster: [4, '#ece3cf'],
  brick: [5, '#a9614a'], kawara: [6, '#6d747a'], slate: [7, '#5d6674'], concrete: [8, '#aaa9a3'], steel: [9, '#8b4a38'],
  glass: [10, '#7fa3b5'], ground: [11, '#8b9a62'], soil: [12, '#8d6f4d'], water: [13, '#4b8797'], stained: [14, '#5577aa'],
  tile: [15, '#b4614a'], mega: [16, '#cfb789'], metal: [17, '#8b9296'], cloth: [18, '#e6dcc4'], ishigaki: [19, '#a09a8c'], asphalt: [20, '#55585a'],
  lamp: [21, '#3d4c55'], leaf: [22, '#5a7a3f'],
};
const rgbCache = new Map();
export function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) rgbCache.set(hex, c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  return c;
}

export class Mesh {
  constructor(cap = 4096) { this.nv = 0; this.ni = 0; this.cap = 0; this.icap = 0; this.grow(cap); this.growI(cap * 2); this.drop = 0; this.base = 0; }
  grow(n) {
    if (n <= this.cap) return;
    const c = Math.max(n, this.cap * 2), up = (T, k, old) => { const a = new T(c * k); if (old) a.set(old); return a; };
    this.pos = up(Float32Array, 3, this.pos); this.nrm = up(Int8Array, 4, this.nrm); this.uv = up(Float32Array, 2, this.uv);
    this.col = up(Uint8Array, 4, this.col); this.aux = up(Float32Array, 2, this.aux); this.cap = c;
  }
  growI(n) { if (n > this.icap) { const c = Math.max(n, this.icap * 2), a = new Uint32Array(c); if (this.idx) a.set(this.idx); this.idx = a; this.icap = c; } }
  reset() { this.nv = this.ni = 0; }
  v(p, n, u, v, c, m) {
    const i = this.nv++; if (i >= this.cap) this.grow(i + 1);
    this.pos.set(p, i * 3);
    this.nrm[i * 4] = n[0] * 127; this.nrm[i * 4 + 1] = n[1] * 127; this.nrm[i * 4 + 2] = n[2] * 127;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    this.col[i * 4] = c[0]; this.col[i * 4 + 1] = c[1]; this.col[i * 4 + 2] = c[2]; this.col[i * 4 + 3] = m;
    this.aux[i * 2] = this.drop; this.aux[i * 2 + 1] = this.base;
    return i;
  }
  tri(a, b, c) { this.growI(this.ni + 3); this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c; }
  // 凸多角形の面。centre から外向きになるよう巻き順をそろえる。
  face(pts, centre, c, m, axis) {
    let n;
    if (pts.length === 4) n = cross(sub(pts[2], pts[0]), sub(pts[3], pts[1]));
    else { n = [0, 0, 0]; for (let i = 1; i < pts.length - 1; i++) n = add(n, cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0]))); }
    if (len(n) < 1e-7) return;
    n = norm(n);
    let fc = [0, 0, 0]; for (const p of pts) fc = add(fc, p); fc = mul(fc, 1 / pts.length);
    if (dot(n, sub(fc, centre)) < 0) { n = mul(n, -1); pts = pts.slice().reverse(); }
    let T, B;
    if (axis && Math.abs(dot(axis, n)) < .9) { T = axis; B = cross(n, T); }
    else if (Math.abs(n[1]) > .985) { T = [1, 0, 0]; B = [0, 0, 1]; }
    else { T = norm(cross([0, 1, 0], n)); B = cross(n, T); }
    const s = this.nv; for (const p of pts) this.v(p, n, dot(p, T), dot(p, B), c, m);
    for (let i = 1; i < pts.length - 1; i++) this.tri(s, s + i, s + i + 1);
  }
  // 8 頂点: 下面 4 点を周回順、続けて上面 4 点。
  hex(p, c, m, axis) {
    let o = [0, 0, 0]; for (const q of p) o = add(o, q); o = mul(o, .125);
    this.face([p[0], p[1], p[2], p[3]], o, c, m, axis); this.face([p[4], p[5], p[6], p[7]], o, c, m, axis);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.face([p[i], p[j], p[j + 4], p[i + 4]], o, c, m, axis); }
  }
  // 凸多角形 pts を d だけ押し出した柱体。
  prism(pts, d, c, m, axis) {
    let o = [0, 0, 0]; for (const q of pts) o = add(o, q); o = add(mul(o, 1 / pts.length), mul(d, .5));
    const e = pts.map(p => add(p, d));
    this.face(pts, o, c, m, axis); this.face(e, o, c, m, axis);
    for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length; this.face([pts[i], pts[j], e[j], e[i]], o, c, m, axis); }
  }
  cyl(a, b, r0, r1, c, m, n = 10) {
    const d = norm(sub(b, a)), ref = Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0], u = norm(cross(ref, d)), w = cross(d, u), L = len(sub(b, a));
    const s = this.nv;
    for (let i = 0; i <= n; i++) {
      const t = i / n * Math.PI * 2, q = add(mul(u, Math.cos(t)), mul(w, Math.sin(t))), arc = i / n * Math.PI * 2 * Math.max(r0, r1);
      this.v(add(a, mul(q, r0)), q, 0, arc, c, m); this.v(add(b, mul(q, r1)), q, L, arc, c, m);
    }
    for (let i = 0; i < n; i++) { const k = s + i * 2; this.tri(k, k + 2, k + 3); this.tri(k, k + 3, k + 1); }
    for (const [p, r, nn, flip] of [[a, r0, mul(d, -1), 1], [b, r1, d, 0]]) if (r > .001) {
      const k = this.nv;
      for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; this.v(add(p, add(mul(u, Math.cos(t) * r), mul(w, Math.sin(t) * r))), nn, Math.cos(t) * r, Math.sin(t) * r, c, m); }
      for (let i = 1; i < n - 1; i++) flip ? this.tri(k, k + i + 1, k + i) : this.tri(k, k + i, k + i + 1);
    }
  }
}
export function boxPts(c, s, ry = 0) {
  const [x, y, z] = c, a = s[0] / 2, h = s[1] / 2, b = s[2] / 2, C = Math.cos(ry), S = Math.sin(ry), out = [];
  for (const yy of [y - h, y + h]) for (const [dx, dz] of [[-a, -b], [a, -b], [a, b], [-a, b]]) out.push([x + dx * C + dz * S, yy, z - dx * S + dz * C]);
  return out;
}
// 幅 w (水平方向)・せい h の角材。
export function beamPts(a, b, w, h = w) {
  const d = norm(sub(b, a)), s = Math.abs(d[1]) > .995 ? [1, 0, 0] : norm(cross([0, 1, 0], d)), u = cross(d, s), out = [];
  for (const q of [a, b]) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(add(q, add(mul(s, i * w / 2), mul(u, j * h / 2))));
  return out;
}
