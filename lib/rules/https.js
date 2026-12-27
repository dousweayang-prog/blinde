// HTTPS et redirection du trafic en clair.
export default {
  id: 'https',
  title: 'HTTPS et redirection',
  category: 'Transport',
  weight: 15,
  why: 'Sans HTTPS, tout ce qui circule (mots de passe, cookies, formulaires) peut être lu ou modifié sur le réseau, par exemple sur un Wi-Fi public. La version http:// doit renvoyer immédiatement vers https://.',
  check({ isHttps, httpsRedirect }) {
    if (isHttps === false) {
      return { status: 'fail', message: 'Le site est servi en HTTP, sans chiffrement.' };
    }
    if (!httpsRedirect) {
      return { status: 'skip', message: 'Non vérifiable en mode « en-têtes collés ».' };
    }
    if (!httpsRedirect.reachable) {
      return { status: 'pass', message: 'Le port 80 ne répond pas : aucun accès en clair possible.' };
    }
    if (httpsRedirect.redirectsToHttps) {
      const permanent = [301, 308].includes(httpsRedirect.status);
      return permanent
        ? { status: 'pass', message: `http:// redirige vers https:// (${httpsRedirect.status}).` }
        : { status: 'warn', message: `Redirection vers https:// en ${httpsRedirect.status}, préfère une redirection permanente (301 ou 308).` };
    }
    return { status: 'fail', message: 'La version http:// du site ne redirige pas vers https://.' };
  },
  fixes: {
    vercel: '// Vercel redirige automatiquement http:// vers https://.\n// Rien à faire si le domaine est bien configuré.',
    netlify: '// Netlify force HTTPS automatiquement une fois le certificat actif.\n// Domain management > HTTPS > Force HTTPS.',
    nginx: 'server {\n  listen 80;\n  server_name exemple.com;\n  return 301 https://$host$request_uri;\n}',
    apache: 'RewriteEngine On\nRewriteCond %{HTTPS} off\nRewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]',
    express: "app.use((req, res, next) => {\n  // derrière un proxy : app.set('trust proxy', 1)\n  if (req.secure) return next();\n  res.redirect(301, `https://${req.headers.host}${req.url}`);\n});",
  },
};
