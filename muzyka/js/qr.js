/* Mini Music Maker – własny generator kodów QR (tryb bajtowy, korekcja L, wersje 1–31). Zwraca macierz true/false. */
(function (root) {
'use strict';
const EC = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30], BL = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16];
const ex = [], lg = []; for (let i = 0, x = 1; i < 255; i++) { ex[i] = x; lg[x] = i; x <<= 1; if (x & 256) x ^= 285; } const mul = (a, b) => a && b ? ex[(lg[a] + lg[b]) % 255] : 0;
const raw = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const n = (v / 7 | 0) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r >> 3; };
const bch = (d, g, n) => { let r = d << n; const gl = 32 - Math.clz32(g); while (32 - Math.clz32(r) >= gl) r ^= g << (32 - Math.clz32(r) - gl); return d << n | r; };
function rs(data, n) { let g = [1]; for (let i = 0; i < n; i++) { const h = Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, ex[i]); }); g = h; } const r = data.concat(Array(n).fill(0)); for (let i = 0; i < data.length; i++) { const f = r[i]; if (f) for (let j = 0; j < g.length; j++) r[i + j] ^= mul(g[j], f); } return r.slice(data.length); }
root.QR = function (text) {
  const by = [...new TextEncoder().encode(text)]; let v = 1; for (; v <= 31; v++) if (by.length * 8 + 4 + (v < 10 ? 8 : 16) <= (raw(v) - EC[v] * BL[v]) * 8) break; if (v > 31) return null;
  const cap = raw(v) - EC[v] * BL[v], bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); }; put(4, 4); put(by.length, v < 10 ? 8 : 16); by.forEach(b => put(b, 8)); put(0, Math.min(4, cap * 8 - bits.length)); while (bits.length & 7) bits.push(0);
  const d = []; for (let i = 0; i < bits.length; i += 8) d.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let p = 236; d.length < cap; p ^= 253) d.push(p);
  const nb = BL[v], sh = cap / nb | 0, lo = cap % nb, B = []; let o = 0; for (let i = 0; i < nb; i++) { const l = sh + (i >= nb - lo ? 1 : 0); B.push(d.slice(o, o += l)); } const E = B.map(b => rs(b, EC[v])), all = [];
  for (let i = 0; i <= sh; i++) B.forEach(b => { if (i < b.length) all.push(b[i]); }); for (let i = 0; i < EC[v]; i++) E.forEach(b => all.push(b[i]));
  const n = 17 + 4 * v, M = Array.from({ length: n }, () => Array(n).fill(false)), F = M.map(r => r.slice()), set = (x, y, k) => { if (x >= 0 && y >= 0 && x < n && y < n) { M[y][x] = !!k; F[y][x] = true; } };
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r !== 2 && r !== 4); }
  if (v > 1) { const k = (v / 7 | 0) + 2, st = Math.ceil((n - 13) / (k * 2 - 2)) * 2, ps = [6]; for (let q = n - 7; ps.length < k; q -= st) ps.splice(1, 0, q); for (const a of ps) for (const b of ps) { if ((a === 6 && b === 6) || (a === 6 && b === n - 7) || (a === n - 7 && b === 6)) continue; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(a + x, b + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); } }
  for (let i = 0; i < n; i++) { if (!F[6][i]) set(i, 6, !(i & 1)); if (!F[i][6]) set(6, i, !(i & 1)); }
  const fmt = m => { const f = bch(1 << 3 | m, 0x537, 10) ^ 0x5412, g = i => f >> i & 1; for (let i = 0; i < 6; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, g(i)); for (let i = 0; i < 8; i++) set(n - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) set(8, n - 15 + i, g(i)); set(8, n - 8, 1); }; fmt(0);
  if (v > 6) { const w = bch(v, 0x1f25, 12); for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = i / 3 | 0; set(a, b, w >> i & 1); set(b, a, w >> i & 1); } }
  let i = 0; for (let x = n - 1; x > 0; x -= 2) { if (x === 6) x = 5; for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) { const a = x - j, y = (x + 1 & 2) ? k : n - 1 - k; if (!F[y][a] && i < all.length * 8) { M[y][a] = !!(all[i >> 3] >> (7 - (i & 7)) & 1); i++; } } }
  const K = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y / 2 | 0)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!F[y][x] && !K[m](x, y)) M[y][x] = !M[y][x]; };
  const score = () => { let s = 0, dk = 0; for (let t = 0; t < 2; t++) for (let y = 0; y < n; y++) { let run = 0, pr = null, w = ''; for (let x = 0; x < n; x++) { const b = t ? M[x][y] : M[y][x]; if (b === pr) { if (++run === 5) s += 3; else if (run > 5) s++; } else { run = 1; pr = b; } w += b ? 1 : 0; if (!t && b) dk++; } s += 40 * ((w.match(/(?=10111010000)/g) || []).length + (w.match(/(?=00001011101)/g) || []).length); } for (let y = 1; y < n; y++) for (let x = 1; x < n; x++) if (M[y][x] === M[y - 1][x] && M[y][x] === M[y][x - 1] && M[y][x] === M[y - 1][x - 1]) s += 3; return s + Math.floor(Math.abs(dk * 20 / n / n - 10)) * 10; };
  let best = 0, bs = 1e9; for (let m = 0; m < 8; m++) { flip(m); fmt(m); const s = score(); if (s < bs) { bs = s; best = m; } flip(m); } flip(best); fmt(best); return M;
};
})(self);
