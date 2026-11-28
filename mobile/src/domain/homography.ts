/**
 * Image <-> court plane mapping.
 *
 * - 4+ point pairs: full projective homography (DLT, least squares for >4).
 * - 3 point pairs: affine (no perspective; flagged as lower accuracy).
 * - 2 point pairs: similarity (rotation + scale + translation; lowest accuracy).
 *
 * Matrices are row-major 3x3 arrays: [h0 h1 h2; h3 h4 h5; h6 h7 h8].
 */
import type { Point } from './court';

export type Mat3 = [number, number, number, number, number, number, number, number, number];

export type CalibrationQuality = 'FULL' | 'AFFINE' | 'SIMILARITY';

export interface PointPair {
  image: Point;
  court: Point;
}

/** Solve A x = b with Gaussian elimination + partial pivoting. Returns null if singular. */
export function solveLinear(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    }
    if (Math.abs(M[pivot][col]) < 1e-12) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      if (f === 0) continue;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Least squares via normal equations (fine for the small, well-conditioned systems here). */
function leastSquares(rows: number[][], rhs: number[]): number[] | null {
  const n = rows[0].length;
  const AtA = Array.from({ length: n }, () => new Array(n).fill(0));
  const Atb = new Array(n).fill(0);
  rows.forEach((row, k) => {
    for (let i = 0; i < n; i++) {
      Atb[i] += row[i] * rhs[k];
      for (let j = 0; j < n; j++) AtA[i][j] += row[i] * row[j];
    }
  });
  return solveLinear(AtA, Atb);
}

/** Normalise points (Hartley) to improve conditioning. Returns transform T such that p' = T p. */
function normaliser(points: Point[]): Mat3 {
  const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
  const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
  const meanDist = points.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / points.length || 1;
  const s = Math.SQRT2 / meanDist;
  return [s, 0, -s * cx, 0, s, -s * cy, 0, 0, 1];
}

export function multiply(a: Mat3, b: Mat3): Mat3 {
  const r = new Array(9).fill(0) as Mat3;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  return r;
}

export function invert(m: Mat3): Mat3 | null {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-15) return null;
  const inv: Mat3 = [
    A,
    -(b * i - c * h),
    b * f - c * e,
    B,
    a * i - c * g,
    -(a * f - c * d),
    C,
    -(a * h - b * g),
    a * e - b * d,
  ];
  return inv.map((v) => v / det) as Mat3;
}

export function apply(H: Mat3, p: Point): Point {
  const w = H[6] * p.x + H[7] * p.y + H[8];
  return {
    x: (H[0] * p.x + H[1] * p.y + H[2]) / w,
    y: (H[3] * p.x + H[4] * p.y + H[5]) / w,
  };
}

function applyTo(T: Mat3, pts: Point[]): Point[] {
  return pts.map((p) => apply(T, p));
}

function projective(pairs: PointPair[]): Mat3 | null {
  const Ts = normaliser(pairs.map((p) => p.image));
  const Td = normaliser(pairs.map((p) => p.court));
  const src = applyTo(Ts, pairs.map((p) => p.image));
  const dst = applyTo(Td, pairs.map((p) => p.court));
  const rows: number[][] = [];
  const rhs: number[] = [];
  src.forEach((s, k) => {
    const d = dst[k];
    rows.push([s.x, s.y, 1, 0, 0, 0, -s.x * d.x, -s.y * d.x]);
    rhs.push(d.x);
    rows.push([0, 0, 0, s.x, s.y, 1, -s.x * d.y, -s.y * d.y]);
    rhs.push(d.y);
  });
  const h = rows.length === 8 ? solveLinear(rows, rhs) : leastSquares(rows, rhs);
  if (!h) return null;
  const Hn: Mat3 = [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  const TdInv = invert(Td);
  if (!TdInv) return null;
  const H = multiply(TdInv, multiply(Hn, Ts));
  return H.map((v) => v / H[8]) as Mat3;
}

function affine(pairs: PointPair[]): Mat3 | null {
  const rows: number[][] = [];
  const rhs: number[] = [];
  pairs.forEach(({ image: s, court: d }) => {
    rows.push([s.x, s.y, 1, 0, 0, 0]);
    rhs.push(d.x);
    rows.push([0, 0, 0, s.x, s.y, 1]);
    rhs.push(d.y);
  });
  const h = rows.length === 6 ? solveLinear(rows, rhs) : leastSquares(rows, rhs);
  if (!h) return null;
  return [h[0], h[1], h[2], h[3], h[4], h[5], 0, 0, 1];
}

function similarity(pairs: PointPair[]): Mat3 | null {
  // x' = a x - b y + tx ; y' = b x + a y + ty
  const rows: number[][] = [];
  const rhs: number[] = [];
  pairs.forEach(({ image: s, court: d }) => {
    rows.push([s.x, -s.y, 1, 0]);
    rhs.push(d.x);
    rows.push([s.y, s.x, 0, 1]);
    rhs.push(d.y);
  });
  const h = rows.length === 4 ? solveLinear(rows, rhs) : leastSquares(rows, rhs);
  if (!h) return null;
  const [a, b, tx, ty] = h;
  return [a, -b, tx, b, a, ty, 0, 0, 1];
}

export interface Homography {
  /** image (normalised 0..1) -> court metres */
  imageToCourt: Mat3;
  /** court metres -> image (normalised 0..1) */
  courtToImage: Mat3;
  quality: CalibrationQuality;
  /** Mean reprojection error of the calibration points, in metres. */
  errorM: number;
}

export function computeHomography(pairs: PointPair[]): Homography | null {
  if (pairs.length < 2) return null;
  const quality: CalibrationQuality =
    pairs.length >= 4 ? 'FULL' : pairs.length === 3 ? 'AFFINE' : 'SIMILARITY';
  const H = quality === 'FULL' ? projective(pairs) : quality === 'AFFINE' ? affine(pairs) : similarity(pairs);
  if (!H || H.some((v) => !Number.isFinite(v))) return null;
  const inv = invert(H);
  if (!inv) return null;
  const errorM =
    pairs.reduce((s, p) => {
      const q = apply(H, p.image);
      return s + Math.hypot(q.x - p.court.x, q.y - p.court.y);
    }, 0) / pairs.length;
  return { imageToCourt: H, courtToImage: inv, quality, errorM };
}
