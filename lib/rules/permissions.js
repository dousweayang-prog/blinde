// Permissions-Policy : désactive les API sensibles inutiles (caméra, micro…).
import { headerFix } from '../fixes.js';

export default {
  id: 'permissions',
  title: 'Permissions-Policy',
  category: 'Confidentialité',
  weight: 5,
  why: 'Cet en-tête coupe l’accès aux fonctions sensibles du navigateur (caméra, micro, géolocalisation…) que ton site n’utilise pas. Un script tiers compromis ne pourra pas s’en servir.',
  check({ headers }) {
    if (headers['permissions-policy']) return { status: 'pass', message: 'Une politique est définie.' };
    if (headers['feature-policy']) {
      return { status: 'warn', message: 'Feature-Policy est l’ancien nom : passe à Permissions-Policy.' };
    }
    return { status: 'warn', message: 'En-tête absent.' };
  },
  fixes: headerFix('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'),
};
