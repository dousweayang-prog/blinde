// Limitation du débit par IP via l'API REST d'Upstash Redis (offre gratuite).
// Une fonction serverless n'a pas de mémoire partagée : le compteur doit être externe.
// Sans variables d'environnement (en local), la limite est désactivée.

const WINDOW_SECONDS = 60;
const MAX_REQUESTS = 10;

export async function checkRateLimit(clientIp) {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!baseUrl || !token) return { allowed: true, remaining: MAX_REQUESTS };

  const key = `blinde:rl:${clientIp}`;
  try {
    const response = await fetch(`${baseUrl}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      // SET … NX crée la clé avec expiration au premier appel, INCR compte
      body: JSON.stringify([
        ['SET', key, 0, 'EX', WINDOW_SECONDS, 'NX'],
        ['INCR', key],
      ]),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) throw new Error(`Upstash ${response.status}`);
    const [, incr] = await response.json();
    const count = Number(incr?.result ?? 0);
    return { allowed: count <= MAX_REQUESTS, remaining: Math.max(0, MAX_REQUESTS - count) };
  } catch (error) {
    // Choix assumé : si Redis est indisponible, on laisse passer (fail open)
    // pour ne pas casser l'outil. Les autres protections restent actives.
    console.error('[rate-limit]', error.message);
    return { allowed: true, remaining: 0 };
  }
}

/** IP du client telle que transmise par Vercel. */
export function getClientIp(req) {
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp) return realIp;
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}
