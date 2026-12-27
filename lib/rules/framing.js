// Protection contre le clickjacking (site affiché dans une iframe piégée).
import { headerFix } from '../fixes.js';
import { parseCsp } from '../csp-parser.js';

export default {
  id: 'framing',
  title: 'Protection anti-clickjacking',
  category: 'Contenu',
  weight: 10,
  why: 'Sans protection, un site malveillant peut afficher le tien dans une iframe invisible et pousser tes visiteurs à cliquer sur des boutons à leur insu (clickjacking).',
  check({ headers }) {
    const csp = headers['content-security-policy'];
    if (csp && parseCsp(csp).has('frame-ancestors')) {
      return { status: 'pass', message: 'frame-ancestors est défini dans la CSP.' };
    }
    const xfo = (headers['x-frame-options'] ?? '').trim().toUpperCase();
    if (xfo === 'DENY' || xfo === 'SAMEORIGIN') {
      return { status: 'pass', message: `X-Frame-Options: ${xfo}.`, details: ['frame-ancestors (CSP) est la version moderne de cet en-tête.'] };
    }
    if (xfo.startsWith('ALLOW-FROM')) {
      return { status: 'warn', message: 'ALLOW-FROM est obsolète et ignoré par les navigateurs modernes.' };
    }
    return { status: 'fail', message: 'Ni frame-ancestors ni X-Frame-Options.' };
  },
  fixes: headerFix('X-Frame-Options', 'SAMEORIGIN'),
};
