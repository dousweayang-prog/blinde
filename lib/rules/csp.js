// Content-Security-Policy : la meilleure défense en profondeur contre le XSS.
import { headerFix } from '../fixes.js';
import { auditCsp } from '../csp-parser.js';

const RECOMMENDED =
  "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'; upgrade-insecure-requests";

export default {
  id: 'csp',
  title: 'Content-Security-Policy (CSP)',
  category: 'Contenu',
  weight: 25,
  why: 'La CSP liste les sources autorisées pour les scripts, styles, images… Si un attaquant réussit à injecter du code (XSS), le navigateur refuse de l’exécuter. C’est l’en-tête le plus puissant, et le plus souvent mal configuré.',
  check({ headers }) {
    const policy = headers['content-security-policy'];
    const reportOnly = headers['content-security-policy-report-only'];

    if (!policy) {
      return reportOnly
        ? { status: 'warn', message: 'CSP en mode report-only : elle signale mais ne bloque rien.' }
        : { status: 'fail', message: 'En-tête absent.' };
    }
    const { issues } = auditCsp(policy);
    if (issues.length === 0) return { status: 'pass', message: 'Politique stricte, aucun point faible détecté.' };
    return {
      status: 'warn',
      message: `CSP présente mais ${issues.length} point${issues.length > 1 ? 's' : ''} faible${issues.length > 1 ? 's' : ''}.`,
      details: issues,
    };
  },
  note: 'Point de départ à adapter : ajoute les domaines externes que ton site utilise vraiment (polices, analytics, CDN), puis teste.',
  fixes: headerFix('Content-Security-Policy', RECOMMENDED),
};
