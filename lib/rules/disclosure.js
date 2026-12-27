// En-têtes qui révèlent la technologie et sa version.
import { removeHeaderFix } from '../fixes.js';

const LEAKY = ['x-powered-by', 'x-aspnet-version', 'x-aspnetmvc-version', 'x-generator'];

export default {
  id: 'disclosure',
  title: 'Fuites d’informations techniques',
  category: 'Confidentialité',
  weight: 5,
  why: 'Afficher « PHP/7.4 » ou « Apache/2.4.29 » ne crée pas de faille, mais indique à un attaquant quelles vulnérabilités connues essayer en premier. Moins il en sait, mieux c’est.',
  check({ headers }) {
    const details = [];
    const server = headers.server;
    if (server && /\d/.test(server)) details.push(`Server: ${server} (la version est visible).`);
    for (const name of LEAKY) {
      if (headers[name]) details.push(`${name}: ${headers[name]}`);
    }
    if (details.length === 0) return { status: 'pass', message: 'Aucune version de logiciel exposée.' };
    return { status: 'warn', message: `${details.length} en-tête${details.length > 1 ? 's' : ''} révèle${details.length > 1 ? 'nt' : ''} la technologie utilisée.`, details };
  },
  fixes: (() => {
    const server = removeHeaderFix('Server');
    const powered = removeHeaderFix('X-Powered-By');
    return {
      vercel: powered.vercel,
      netlify: powered.netlify,
      nginx: `${server.nginx}\n${powered.nginx}`,
      apache: `${server.apache}\n${powered.apache}\n# PHP : expose_php = Off dans php.ini`,
      express: powered.express,
    };
  })(),
};
