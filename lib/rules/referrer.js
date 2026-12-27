// Referrer-Policy : contrôle l'URL transmise aux sites externes.
import { headerFix } from '../fixes.js';

const UNSAFE = ['unsafe-url', 'no-referrer-when-downgrade'];

export default {
  id: 'referrer',
  title: 'Referrer-Policy',
  category: 'Confidentialité',
  weight: 5,
  why: 'Quand un visiteur clique sur un lien externe, l’URL complète de ta page peut être transmise, avec parfois des données sensibles (jetons, identifiants dans l’URL). Cet en-tête limite ce qui est envoyé.',
  check({ headers }) {
    const raw = headers['referrer-policy'];
    if (!raw) {
      return { status: 'warn', message: 'En-tête absent : le navigateur applique sa valeur par défaut.' };
    }
    // plusieurs valeurs possibles : la dernière reconnue s'applique
    const value = raw.split(',').map((v) => v.trim().toLowerCase()).filter(Boolean).at(-1);
    if (UNSAFE.includes(value)) return { status: 'fail', message: `« ${value} » transmet l’URL complète à tous les sites.` };
    return { status: 'pass', message: `Politique « ${value} ».` };
  },
  fixes: headerFix('Referrer-Policy', 'strict-origin-when-cross-origin'),
};
