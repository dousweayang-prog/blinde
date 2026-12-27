// Transforme des en-têtes collés (copiés depuis les DevTools ou curl -I) en objet.

const MAX_INPUT_LENGTH = 20000;
const HEADER_LINE = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+)\s*:\s*(.*)$/;

export function parseRawHeaders(text) {
  // objet sans prototype : un en-tête nommé « __proto__ » ne peut rien polluer
  const headers = Object.create(null);
  const cookies = [];
  const input = String(text ?? '').slice(0, MAX_INPUT_LENGTH);

  for (const rawLine of input.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^HTTP\/\d/i.test(line)) continue; // ligne de statut « HTTP/2 200 »
    const match = HEADER_LINE.exec(line);
    if (!match) continue;

    const name = match[1].toLowerCase();
    const value = match[2].trim();
    if (name === 'set-cookie') {
      cookies.push(value);
    } else {
      // en-têtes répétés : on les fusionne comme le fait HTTP
      headers[name] = name in headers ? `${headers[name]}, ${value}` : value;
    }
  }
  return { headers, cookies };
}
