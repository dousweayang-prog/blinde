// Garde anti-SSRF : empêche l'outil d'atteindre un réseau interne,
// localhost ou les métadonnées cloud à partir d'une URL fournie par un inconnu.
import { BlockList, isIP } from 'node:net';
import { lookup as dnsLookup } from 'node:dns';
import { promises as dns } from 'node:dns';
import { Agent } from 'undici';
import { raceSignal } from './deadline.js';

const MAX_URL_LENGTH = 2048;
const ALLOWED_PORTS = new Set(['', '80', '443']);

// Plages d'adresses jamais joignables depuis l'outil.
// Deux listes séparées : une BlockList mixte compare aussi les IPv4
// aux règles IPv6 (::ffff:0:0/96), ce qui bloquerait tout l'IPv4.
const blockListV4 = new BlockList();
const blockListV6 = new BlockList();
const IPV4_RANGES = [
  ['0.0.0.0', 8], // « ce réseau »
  ['10.0.0.0', 8], // privé
  ['100.64.0.0', 10], // CGNAT
  ['127.0.0.0', 8], // loopback
  ['169.254.0.0', 16], // lien local + métadonnées cloud (169.254.169.254)
  ['172.16.0.0', 12], // privé
  ['192.0.0.0', 24], // affectations IETF
  ['192.0.2.0', 24], // documentation
  ['192.88.99.0', 24], // relais 6to4 (obsolète)
  ['192.168.0.0', 16], // privé
  ['198.18.0.0', 15], // tests de performance
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 4], // multicast
  ['240.0.0.0', 4], // réservé + broadcast
];
// En IPv6, on part de la seule plage publique attribuée (2000::/3) : loopback,
// ULA, lien local, NAT64 et IPv4 encapsulées sont refusés d'office.
// Il reste à exclure les plages spéciales qu'elle contient.
const publicV6 = new BlockList();
publicV6.addSubnet('2000::', 3, 'ipv6');
const IPV6_RANGES = [
  ['2001::', 23], // affectations IETF, dont Teredo (IPv4 encapsulée)
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4 (IPv4 encapsulée)
  ['3fff::', 20], // documentation
];
for (const [net, prefix] of IPV4_RANGES) blockListV4.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of IPV6_RANGES) blockListV6.addSubnet(net, prefix, 'ipv6');

export class UnsafeUrlError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsafeUrlError';
  }
}

/** Indique si une adresse IP est publique (donc autorisée). */
export function isPublicIp(address) {
  const version = isIP(address);
  if (version === 0) return false;
  if (version === 4) return !blockListV4.check(address, 'ipv4');
  return publicV6.check(address, 'ipv6') && !blockListV6.check(address, 'ipv6');
}

/**
 * Vérifie la forme de l'URL (sans réseau) et renvoie un objet URL normalisé.
 * Une saisie sans schéma est considérée comme https://.
 */
export function parseTargetUrl(input) {
  if (typeof input !== 'string') throw new UnsafeUrlError('URL manquante');
  const raw = input.trim();
  if (!raw || raw.length > MAX_URL_LENGTH) throw new UnsafeUrlError('URL vide ou trop longue');

  let url;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    throw new UnsafeUrlError('URL invalide');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UnsafeUrlError('Seuls http et https sont acceptés');
  }
  if (url.username || url.password) throw new UnsafeUrlError('Identifiants interdits dans l’URL');
  if (!ALLOWED_PORTS.has(url.port)) throw new UnsafeUrlError('Seuls les ports 80 et 443 sont acceptés');

  const host = stripBrackets(url.hostname).toLowerCase();
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new UnsafeUrlError('Hôte interne refusé');
  }
  // Adresse IP écrite en dur (new URL normalise déjà « 2130706433 » en 127.0.0.1)
  if (isIP(host) && !isPublicIp(host)) throw new UnsafeUrlError('Adresse IP non publique refusée');
  if (!isIP(host) && !host.includes('.')) throw new UnsafeUrlError('Nom de domaine incomplet');

  url.hash = '';
  return url;
}

/**
 * Validation complète avant requête : forme de l'URL + résolution DNS.
 * Sert surtout à renvoyer un message clair ; la vraie barrière est
 * safeLookup, appliquée au moment de la connexion (anti DNS rebinding).
 */
export async function assertPublicUrl(input, signal = AbortSignal.timeout(5000)) {
  const url = parseTargetUrl(input);
  const host = stripBrackets(url.hostname);
  if (isIP(host)) return url;

  let records;
  try {
    records = await raceSignal(dns.lookup(host, { all: true, verbatim: true }), signal);
  } catch (error) {
    if (signal.aborted) throw error; // délai dépassé, pas un domaine inconnu
    throw new UnsafeUrlError('Nom de domaine introuvable');
  }
  if (records.length === 0 || records.some((record) => !isPublicIp(record.address))) {
    throw new UnsafeUrlError('Ce domaine pointe vers une adresse non publique');
  }
  return url;
}

/**
 * Remplace la résolution DNS de Node au moment où la socket s'ouvre.
 * Même si le DNS change entre la validation et la connexion,
 * une IP privée est refusée ici.
 */
export function safeLookup(hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    const blocked = addresses.find((entry) => !isPublicIp(entry.address));
    if (blocked || addresses.length === 0) {
      return callback(new UnsafeUrlError('Connexion vers une adresse non publique bloquée'));
    }
    if (options.all) return callback(null, addresses);
    return callback(null, addresses[0].address, addresses[0].family);
  });
}

/** Agent HTTP dédié : DNS contrôlé, délais courts, pas de réutilisation agressive. */
export const safeAgent = new Agent({
  connect: { lookup: safeLookup, timeout: 5000 },
  headersTimeout: 8000,
  bodyTimeout: 2000,
  maxResponseSize: 1024 * 1024,
});

function stripBrackets(host) {
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
}
