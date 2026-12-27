// GET /api/scan?url=exemple.com
// Récupère les en-têtes HTTP d'un site public. Aucune analyse ici :
// l'analyse se fait dans lib/ (côté navigateur), l'API reste minimale.
import { fetch } from 'undici';
import { assertPublicUrl, safeAgent, UnsafeUrlError } from './_lib/ssrf.js';
import { withTimeout } from './_lib/deadline.js';
import { checkRateLimit, getClientIp } from './_lib/rate-limit.js';

const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 8000;
// budget total d'une analyse, inférieur à maxDuration (vercel.json)
const SCAN_TIMEOUT_MS = 15000;
const USER_AGENT = 'BlindeAudit/1.0 (+https://github.com/dousweayang-prog/blinde)';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Méthode non autorisée' });
  }

  const limit = await checkRateLimit(getClientIp(req));
  res.setHeader('X-RateLimit-Remaining', String(limit.remaining));
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfter));
    return res.status(429).json({ error: 'Trop d’analyses. Réessaie dans une minute.' });
  }

  try {
    const deadline = AbortSignal.timeout(SCAN_TIMEOUT_MS);
    const startUrl = await assertPublicUrl(req.query.url, deadline);
    const [main, httpsRedirect] = await Promise.all([
      followRedirects(startUrl, deadline),
      checkHttpsRedirect(startUrl.hostname, deadline),
    ]);

    return res.status(200).json({
      requestedUrl: startUrl.href,
      finalUrl: main.finalUrl,
      status: main.status,
      hops: main.hops,
      headers: main.headers,
      cookies: main.cookies,
      httpsRedirect,
      scannedAt: new Date().toISOString(),
    });
  } catch (error) {
    return sendError(res, error);
  }
}

/** Suit les redirections à la main en revalidant chaque destination. */
async function followRedirects(startUrl, deadline) {
  let current = startUrl;
  const hops = [];

  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const response = await requestHeaders(current, deadline);
    hops.push({ url: current.href, status: response.status });

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      // une redirection vers localhost serait bloquée ici
      current = await assertPublicUrl(new URL(location, current).href, deadline);
      continue;
    }

    const cookies = response.headers.getSetCookie();
    // objet sans prototype : un en-tête nommé « __proto__ » ne peut rien polluer
    const headers = Object.create(null);
    for (const [name, value] of response.headers) {
      if (name !== 'set-cookie') headers[name] = value;
    }
    return { finalUrl: current.href, status: response.status, hops, headers, cookies };
  }
  throw new UnsafeUrlError('Trop de redirections');
}

/** HEAD d'abord (pas de corps), GET en repli si le serveur refuse HEAD. */
async function requestHeaders(url, deadline) {
  let response = await send(url, 'HEAD', deadline);
  if ([400, 403, 405, 501].includes(response.status)) {
    response = await send(url, 'GET', deadline);
  }
  return response;
}

async function send(url, method, deadline, timeout = REQUEST_TIMEOUT_MS) {
  const response = await fetch(url, {
    method,
    redirect: 'manual',
    dispatcher: safeAgent,
    signal: withTimeout(deadline, timeout),
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,*/*;q=0.8' },
  });
  // on ne lit jamais le corps : on le libère tout de suite
  await response.body?.cancel().catch(() => {});
  return response;
}

/** La version http:// du site renvoie-t-elle vers https:// ? */
async function checkHttpsRedirect(hostname, deadline) {
  try {
    const response = await send(new URL(`http://${hostname}/`), 'HEAD', deadline, 5000);
    const location = response.headers.get('location') ?? '';
    return {
      reachable: true,
      status: response.status,
      redirectsToHttps: response.status >= 300 && response.status < 400 && location.startsWith('https://'),
    };
  } catch {
    // port 80 fermé : aucun trafic en clair possible, ce n'est pas un défaut
    return { reachable: false, status: null, redirectsToHttps: false };
  }
}

function sendError(res, error) {
  const cause = error?.cause;
  if (error instanceof UnsafeUrlError) return res.status(400).json({ error: error.message });
  if (cause instanceof UnsafeUrlError) return res.status(400).json({ error: cause.message });
  if (error?.name === 'TimeoutError' || cause?.name === 'TimeoutError' || ['UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'].includes(cause?.code)) {
    return res.status(504).json({ error: 'Le site met trop de temps à répondre' });
  }
  // message générique : aucun détail interne renvoyé au client
  console.error('[scan]', error?.message, cause?.code);
  return res.status(502).json({ error: 'Impossible de joindre ce site' });
}
