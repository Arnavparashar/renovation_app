import { createHash, timingSafeEqual } from 'crypto'

/**
 * Constant-time string comparison for secrets and signatures (T2.10, SECURITY-AUDIT S-05).
 * Both values are hashed first, so the comparison takes the same time whatever their lengths
 * and never throws on a length mismatch. Missing values never match.
 */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length === 0 || b.length === 0) return false
  const ha = createHash('sha256').update(a, 'utf8').digest()
  const hb = createHash('sha256').update(b, 'utf8').digest()
  return timingSafeEqual(ha, hb)
}
