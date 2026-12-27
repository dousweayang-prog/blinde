// Attributs de sécurité des cookies.
export default {
  id: 'cookies',
  title: 'Cookies',
  category: 'Session',
  weight: 10,
  why: 'Les cookies portent souvent la session de l’utilisateur. Secure les réserve à HTTPS, HttpOnly les cache au JavaScript (donc à un XSS), SameSite limite leur envoi depuis d’autres sites (CSRF).',
  check({ cookies }) {
    if (!cookies || cookies.length === 0) {
      return { status: 'skip', message: 'Aucun cookie déposé sur cette page.' };
    }
    const details = [];
    let worst = 'pass';
    for (const raw of cookies) {
      const [pair, ...attributes] = raw.split(';');
      const name = pair.split('=')[0].trim() || '(sans nom)';
      const attrs = attributes.map((a) => a.trim().toLowerCase());
      const missing = [];
      if (!attrs.includes('secure')) missing.push('Secure');
      if (!attrs.includes('httponly')) missing.push('HttpOnly');
      if (!attrs.some((a) => a.startsWith('samesite='))) missing.push('SameSite');
      if (missing.length === 0) continue;

      details.push(`${name} : il manque ${missing.join(', ')}.`);
      if (missing.includes('Secure')) worst = 'fail';
      else if (worst === 'pass') worst = 'warn';
    }
    const total = cookies.length;
    if (worst === 'pass') return { status: 'pass', message: `${total} cookie${total > 1 ? 's' : ''}, tous correctement protégés.` };
    details.push('HttpOnly peut être volontairement absent si le JavaScript doit lire le cookie (rarement le cas pour une session).');
    return { status: worst, message: `${details.length - 1} cookie${details.length > 2 ? 's' : ''} sur ${total} à corriger.`, details };
  },
  fixes: {
    vercel: '// Les cookies sont posés par ton code (fonction, framework) :\n// voir l\'onglet Express ou la doc de ton framework.',
    netlify: '// Les cookies sont posés par ton code (fonction, framework) :\n// voir l\'onglet Express ou la doc de ton framework.',
    nginx: '# Nginx ≥ 1.19.3, pour les cookies d\'une application en amont\nproxy_cookie_flags ~ secure httponly samesite=lax;',
    apache: '<IfModule mod_headers.c>\n  Header always edit Set-Cookie (.*) "$1; Secure; HttpOnly; SameSite=Lax"\n</IfModule>',
    express: "res.cookie('session', token, {\n  secure: true,\n  httpOnly: true,\n  sameSite: 'lax',\n  maxAge: 1000 * 60 * 60, // 1 h\n});",
  },
};
