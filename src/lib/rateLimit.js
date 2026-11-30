/**
 * Lightweight sliding-window rate limiter for sensitive API endpoints
 */

const buckets = new Map();

export function checkRateLimit(request, keyPrefix, maxRequests = 30, windowMs = 60_000) {
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : 'local';
  const key = `${keyPrefix}:${ip}`;
  const now = Date.now();

  let timestamps = buckets.get(key) || [];
  timestamps = timestamps.filter((ts) => now - ts < windowMs);

  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }

  timestamps.push(now);
  buckets.set(key, timestamps);
  return { allowed: true };
}
