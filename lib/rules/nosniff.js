// X-Content-Type-Options : interdit au navigateur de deviner le type des fichiers.
import { headerFix } from '../fixes.js';

export default {
  id: 'nosniff',
  title: 'X-Content-Type-Options',
  category: 'Contenu',
  weight: 5,
  why: 'Sans nosniff, un navigateur peut interpréter un fichier texte ou une image comme du JavaScript. Un fichier envoyé par un utilisateur peut alors devenir un script exécuté.',
  check({ headers }) {
    const value = (headers['x-content-type-options'] ?? '').trim().toLowerCase();
    if (value === 'nosniff') return { status: 'pass', message: 'nosniff est actif.' };
    if (value) return { status: 'fail', message: `Valeur invalide « ${value} » : seule nosniff existe.` };
    return { status: 'fail', message: 'En-tête absent.' };
  },
  fixes: headerFix('X-Content-Type-Options', 'nosniff'),
};
