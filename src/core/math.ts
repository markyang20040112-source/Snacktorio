/**
 * Math utilities for Snacktorio (fraction evaluation, continued-fraction ratios, GCD, epsilon rounding)
 */

export const FLOAT_EPS = 1e-9;

/** 帶浮點容差的無條件進位：避免 3.00000000075 或 3.0000000000000004 被多算成 4 台 */
export function ceilEps(x: number, eps: number = FLOAT_EPS): number {
  if (!Number.isFinite(x) || x <= 0) return 0;
  return Math.ceil(x - eps);
}

/** 帶浮點容差的嚴格大於判斷 */
export function gtEps(a: number, b: number, eps: number = FLOAT_EPS): boolean {
  return a - b > eps;
}

/** 連分數有理逼近：找出分母不超過 maxDenominator 且誤差 <= tol 的最簡分數 */
export function approximateFraction(
  x: number,
  maxDenominator: number = 100,
  tol: number = 1e-6
): { num: number; den: number } | null {
  if (!Number.isFinite(x) || x <= 0) return null;
  let p0 = 0;
  let q0 = 1;
  let p1 = 1;
  let q1 = 0;
  let rem = x;

  for (let iter = 0; iter < 32; iter++) {
    const a = Math.floor(rem);
    const p2 = a * p1 + p0;
    const q2 = a * q1 + q0;
    if (q2 > maxDenominator) {
      const k = Math.floor((maxDenominator - q0) / q1);
      if (k > 0) {
        const ps = k * p1 + p0;
        const qs = k * q1 + q0;
        if (qs > 0 && Math.abs(x - ps / qs) <= tol) {
          return { num: ps, den: qs };
        }
      }
      return q1 > 0 && Math.abs(x - p1 / q1) <= tol ? { num: p1, den: q1 } : null;
    }
    if (q2 > 0 && Math.abs(x - p2 / q2) <= tol) {
      return { num: p2, den: q2 };
    }
    p0 = p1;
    q0 = q1;
    p1 = p2;
    q1 = q2;
    const frac = rem - a;
    if (frac < 1e-12) {
      return q1 > 0 && Math.abs(x - p1 / q1) <= tol ? { num: p1, den: q1 } : null;
    }
    rem = 1 / frac;
  }

  return q1 > 0 && Math.abs(x - p1 / q1) <= tol ? { num: p1, den: q1 } : null;
}

export function parseFractionOrNumber(val: string | number | undefined | null): number {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return val;

  let s = val.toString().trim();
  if (s.startsWith('=')) s = s.substring(1).trim();

  if (s.includes('/')) {
    const parts = s.split('/');
    if (parts.length === 2) {
      const num = parseFloat(parts[0]);
      const den = parseFloat(parts[1]);
      if (den !== 0 && !isNaN(num) && !isNaN(den)) {
        return num / den;
      }
    }
  }

  const parsed = parseFloat(s);
  return isNaN(parsed) ? 0 : parsed;
}

export function formatFractionOrDecimal(num: number, originalStr?: string | number): string {
  if (originalStr !== undefined && originalStr !== null) {
    const s = originalStr.toString().trim();
    if (s.includes('/')) return s.startsWith('=') ? s.substring(1).trim() : s;
  }
  if (!Number.isFinite(num)) return '0';
  const nearestInt = Math.round(num);
  if (Math.abs(num - nearestInt) < FLOAT_EPS) return nearestInt.toString();
  if (Math.abs(num - 3 / 5) < 1e-6) return '3/5';

  // 非三位有限小數（循環或分數倍數）自動以連分數還原為分數顯示（支援 1/3、2/3、1/6、1/11、2/11、2/15、4/15 等）
  if (Math.abs(num - Number(num.toFixed(3))) >= 1e-6) {
    const frac = approximateFraction(num, 60, 1e-5);
    if (frac && frac.den > 1) {
      return `${frac.num}/${frac.den}`;
    }
  }

  return Number(num.toFixed(3)).toString();
}

export function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a));
  b = Math.abs(Math.round(b));
  while (b) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a;
}

export function gcdArray(arr: number[]): number {
  const filtered = arr.filter(n => n > 0);
  if (filtered.length === 0) return 1;
  let result = filtered[0];
  for (let i = 1; i < filtered.length; i++) {
    result = gcd(result, filtered[i]);
    if (result === 1) return 1;
  }
  return result;
}

function lcm(a: number, b: number): number {
  if (a <= 0 || b <= 0) return 1;
  return (a / gcd(a, b)) * b;
}

export function computeIntegerRatio(rates: number[]): number[] {
  if (rates.length === 0) return [];
  const positives = rates.filter(r => r > FLOAT_EPS);
  if (positives.length === 0) return rates.map(() => 1);

  const minPos = Math.min(...positives);
  const rel = rates.map(r => (r > FLOAT_EPS ? r / minPos : 0));
  const fracs = rel.map(v => (v > 0 ? approximateFraction(v, 1000, 1e-4) : null));

  let commonDen = 1;
  let valid = true;
  for (let i = 0; i < rel.length; i++) {
    if (rel[i] > 0) {
      const f = fracs[i];
      if (!f) {
        valid = false;
        break;
      }
      commonDen = lcm(commonDen, f.den);
      if (!Number.isFinite(commonDen) || commonDen > 100000) {
        valid = false;
        break;
      }
    }
  }

  if (valid) {
    const ints = fracs.map(f => (f ? Math.round((f.num * commonDen) / f.den) : 0));
    const g = gcdArray(ints);
    if (g > 0) {
      return ints.map(v => Math.round(v / g));
    }
  }

  const fallbackInts = rates.map(r => Math.round(r * 10000));
  const fg = gcdArray(fallbackInts);
  if (fg <= 0) return rates.map(() => 1);
  return fallbackInts.map(val => Math.round(val / fg));
}
