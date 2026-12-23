// ベクトル演算とメッシュ生成。座標は 1 単位 = 1 m、+Y が上。
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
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
  lamp: [21, '#3d4c55'], leaf: [22, '#5a7a3f'], marble: [23, '#e4dac4'],
};
const rgbCache = new Map();
export function rgb(hex) {
  let c = rgbCache.get(hex);
  if (!c) rgbCache.set(hex, c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)));
  return c;
}

const SIDES = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 5, 4, 1, 2, 6, 5, 2, 3, 7, 6, 3, 0, 4, 7]; // 直方体の6面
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
  // 毎コマ数千回呼ぶので、配列を作らずに face() と同じ結果を書き込む。
  hex(p, c, m, axis) {
    let ox = 0, oy = 0, oz = 0; for (let i = 0; i < 8; i++) { ox += p[i][0]; oy += p[i][1]; oz += p[i][2]; } ox /= 8; oy /= 8; oz /= 8;
    if (this.nv + 24 > this.cap) this.grow(this.nv + 24); this.growI(this.ni + 36); const { pos, nrm, uv, col, aux, idx } = this;
    for (let q = 0; q < 24; q += 4) {
      const a = p[SIDES[q]], b = p[SIDES[q + 1]], d = p[SIDES[q + 2]], e = p[SIDES[q + 3]], ux = d[0] - a[0], uy = d[1] - a[1], uz = d[2] - a[2], vx = e[0] - b[0], vy = e[1] - b[1], vz = e[2] - b[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-7) continue;
      const flip = nx * ((a[0] + b[0] + d[0] + e[0]) / 4 - ox) + ny * ((a[1] + b[1] + d[1] + e[1]) / 4 - oy) + nz * ((a[2] + b[2] + d[2] + e[2]) / 4 - oz) < 0, k = (flip ? -1 : 1) / l; nx *= k; ny *= k; nz *= k;
      let tx, ty, tz, bx, by, bz;
      if (axis && Math.abs(axis[0] * nx + axis[1] * ny + axis[2] * nz) < .9) { tx = axis[0]; ty = axis[1]; tz = axis[2]; bx = ny * tz - nz * ty; by = nz * tx - nx * tz; bz = nx * ty - ny * tx; }
      else if (Math.abs(ny) > .985) { tx = 1; ty = tz = bx = by = 0; bz = 1; }
      else { const h = Math.sqrt(nx * nx + nz * nz) || 1; tx = nz / h; ty = 0; tz = -nx / h; bx = ny * tz; by = nz * tx - nx * tz; bz = -ny * tx; }
      const s = this.nv; for (let w = 0; w < 4; w++) {
        const v = p[SIDES[q + (flip ? 3 - w : w)]], i = this.nv++, x = v[0], y = v[1], z = v[2];
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; nrm[i * 4] = nx * 127; nrm[i * 4 + 1] = ny * 127; nrm[i * 4 + 2] = nz * 127; uv[i * 2] = x * tx + y * ty + z * tz; uv[i * 2 + 1] = x * bx + y * by + z * bz;
        col[i * 4] = c[0]; col[i * 4 + 1] = c[1]; col[i * 4 + 2] = c[2]; col[i * 4 + 3] = m; aux[i * 2] = this.drop; aux[i * 2 + 1] = this.base;
      }
      const n = this.ni; idx[n] = s; idx[n + 1] = s + 1; idx[n + 2] = s + 2; idx[n + 3] = s; idx[n + 4] = s + 2; idx[n + 5] = s + 3; this.ni += 6;
    }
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
  const x = c[0], y = c[1], z = c[2], a = s[0] / 2, h = s[1] / 2, b = s[2] / 2, C = Math.cos(ry), S = Math.sin(ry), aC = a * C, aS = a * S, bC = b * C, bS = b * S, l = y - h, u = y + h;
  const x0 = x - aC - bS, z0 = z + aS - bC, x1 = x + aC - bS, z1 = z - aS - bC, x2 = x + aC + bS, z2 = z - aS + bC, x3 = x - aC + bS, z3 = z + aS + bC;
  return [[x0, l, z0], [x1, l, z1], [x2, l, z2], [x3, l, z3], [x0, u, z0], [x1, u, z1], [x2, u, z2], [x3, u, z3]];
}
// 幅 w (水平方向)・せい h の角材。
export function beamPts(a, b, w, h = w) {
  const d = norm(sub(b, a)), s = Math.abs(d[1]) > .995 ? [1, 0, 0] : norm(cross([0, 1, 0], d)), u = cross(d, s), out = [];
  for (const q of [a, b]) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(add(q, add(mul(s, i * w / 2), mul(u, j * h / 2))));
  return out;
}
