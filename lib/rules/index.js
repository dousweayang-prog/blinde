// Liste des règles. Pour en ajouter une : créer un fichier ici et l'importer.
import https from './https.js';
import hsts from './hsts.js';
import csp from './csp.js';
import framing from './framing.js';
import nosniff from './nosniff.js';
import referrer from './referrer.js';
import permissions from './permissions.js';
import cookies from './cookies.js';
import disclosure from './disclosure.js';
import legacy from './legacy.js';
import cors from './cors.js';

export const rules = [https, hsts, csp, framing, nosniff, referrer, permissions, cookies, disclosure, cors, legacy];
