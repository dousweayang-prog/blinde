// CORS : qui peut lire les réponses depuis un autre site.
import { headerFix } from '../fixes.js';

export default {
  id: 'cors',
  title: 'CORS',
  category: 'Contenu',
  weight: 5,
  why: 'CORS indique quels sites peuvent lire tes réponses depuis le navigateur d’un visiteur. Ouvrir à tous (*) est acceptable pour des données publiques, jamais pour des données liées à une session.',
  check({ headers }) {
    const origin = headers['access-control-allow-origin'];
    const credentials = (headers['access-control-allow-credentials'] ?? '').toLowerCase() === 'true';
    if (!origin) return { status: 'skip', message: 'Pas de CORS sur cette page (comportement par défaut, sûr).' };
    if (origin.trim() === '*' && credentials) {
      return { status: 'fail', message: 'Origine * combinée à Allow-Credentials: true : configuration incohérente et risquée.' };
    }
    if (origin.trim() === 'null') {
      return { status: 'fail', message: 'Origine « null » autorisée : exploitable depuis une iframe sandbox ou un fichier local.' };
    }
    if (origin.trim() === '*') {
      return { status: 'skip', message: 'Ouvert à tous les sites (*). Acceptable seulement pour des données publiques.' };
    }
    return { status: 'pass', message: `Limité à ${origin}.` };
  },
  fixes: headerFix('Access-Control-Allow-Origin', 'https://ton-front.exemple.com'),
};
