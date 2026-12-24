import { createHash, timingSafeEqual } from 'crypto';

// Compares a secret without leaking through timing how much of it matched.
export function safeEqual(given: unknown, secret: string): boolean {
  if (typeof given !== 'string') return false;
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(given), hash(secret));
}
