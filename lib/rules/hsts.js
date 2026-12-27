// Strict-Transport-Security : force le navigateur à n'utiliser que HTTPS.
import { headerFix } from '../fixes.js';

const ONE_YEAR = 31536000;
const SIX_MONTHS = 15552000;

export default {
  id: 'hsts',
  title: 'Strict-Transport-Security (HSTS)',
  category: 'Transport',
  weight: 15,
  why: 'HSTS dit au navigateur : « pour ce site, n’utilise plus jamais HTTP ». Il empêche les attaques qui interceptent la toute première requête en clair (SSL stripping).',
  check({ headers }) {
    const value = headers['strict-transport-security'];
    if (!value) return { status: 'fail', message: 'En-tête absent.' };

    const maxAge = Number(/max-age\s*=\s*"?(\d+)/i.exec(value)?.[1] ?? 0);
    const details = [];
    if (!/includesubdomains/i.test(value)) details.push('Ajoute includeSubDomains pour protéger aussi les sous-domaines.');
    if (!/preload/i.test(value)) details.push('Avec preload, ton domaine peut être inscrit dans la liste HSTS des navigateurs (hstspreload.org).');

    if (maxAge === 0) return { status: 'fail', message: 'max-age vaut 0 : HSTS est désactivé.', details };
    if (maxAge < SIX_MONTHS) return { status: 'warn', message: `max-age trop court (${maxAge} s). Vise au moins un an.`, details };
    return {
      status: 'pass',
      message: maxAge >= ONE_YEAR ? 'Durée d’au moins un an.' : 'Durée correcte, un an serait idéal.',
      details,
    };
  },
  fixes: headerFix('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload'),
};
