// Limitation du débit par IP, par fenêtres fixes d'une minute.
// Avec Upstash Redis, le compteur est partagé entre toutes les instances.
// Sans Upstash, ou s'il est en panne, un compteur en mémoire prend le relais :
// il est propre à chaque instance, donc moins strict, mais jamais absent.
import { isIP } from 'node:net';

const WINDOW_SECONDS = 60;
const MAX_REQUESTS = 10;
const MAX_MEMORY_KEYS = 10_000;

const memory = { window: 0, counts: new Map() };

export async function checkRateLimit(clientIp, now = Date.now()) {
  const seconds = Math.floor(now / 1000);
  const window = Math.floor(seconds / WINDOW_SECONDS);
  const key = `blinde:rl:${rateLimitKey(clientIp)}:${window}`;

  let count;
  try {
    count = (await countInRedis(key)) ?? countInMemory(key, window);
  } catch (error) {
    console.error('[rate-limit]', error.message);
    count = countInMemory(key, window);
  }
  return {
    allowed: count <= MAX_REQUESTS,
    remaining: Math.max(0, MAX_REQUESTS - count),
    retryAfter: WINDOW_SECONDS - (seconds % WINDOW_SECONDS),
  };
}

/** Compteur partagé. Renvoie null si Upstash n'est pas configuré. */
async function countInRedis(key) {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!baseUrl || !token) return null;

  const response = await fetch(`${baseUrl}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    // la clé contient le numéro de la fenêtre : elle ne peut pas bloquer une IP au-delà
    body: JSON.stringify([
      ['INCR', key],
      ['EXPIRE', key, WINDOW_SECONDS],
    ]),
    signal: AbortSignal.timeout(2000),
  });
  if (!response.ok) throw new Error(`Upstash ${response.status}`);
  const [incr] = await response.json();
  // Upstash peut répondre 200 avec une erreur par commande
  if (!Number.isInteger(incr?.result)) throw new Error('Réponse Upstash inattendue');
  return incr.result;
}

function countInMemory(key, window) {
  if (memory.window !== window) {
    memory.window = window;
    memory.counts.clear();
  }
  const count = (memory.counts.get(key) ?? 0) + 1;
  // mémoire bornée : on oublie la clé la plus ancienne
  if (count === 1 && memory.counts.size >= MAX_MEMORY_KEYS) {
    memory.counts.delete(memory.counts.keys().next().value);
  }
  memory.counts.set(key, count);
  return count;
}

/**
 * Un abonné IPv6 dispose en général d'un bloc /64 entier : on limite le bloc,
 * sinon il suffirait de changer d'adresse à chaque requête.
 */
export function rateLimitKey(ip) {
  if (isIP(ip) !== 6) return ip;
  const address = ip.split('%')[0].toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (mapped) return mapped[1];

  const [head, tail] = address.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array(Math.max(0, zeros)).fill('0'), ...right];
  return `${groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')}::/64`;
}

/** IP du client telle que transmise par Vercel. */
export function getClientIp(req) {
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp) return realIp;
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded) return forwarded.split(',')[0].trim();
  return 'unknown';
}
