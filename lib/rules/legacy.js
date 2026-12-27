// X-XSS-Protection : en-tête obsolète, parfois dangereux.
import { headerFix } from '../fixes.js';

export default {
  id: 'legacy-xss',
  title: 'X-XSS-Protection (obsolète)',
  category: 'Contenu',
  weight: 2,
  why: 'L’ancien filtre XSS des navigateurs a été retiré car il pouvait lui-même être exploité pour faire fuiter des données. Il faut l’omettre ou le désactiver avec 0, et compter sur la CSP.',
  check({ headers }) {
    const value = headers['x-xss-protection'];
    if (value === undefined) return { status: 'pass', message: 'Absent, comme recommandé.' };
    if (value.trim().startsWith('0')) return { status: 'pass', message: 'Désactivé avec 0, comme recommandé.' };
    return { status: 'warn', message: `Valeur « ${value} » : ce filtre obsolète devrait être désactivé.` };
  },
  fixes: headerFix('X-XSS-Protection', '0'),
};
