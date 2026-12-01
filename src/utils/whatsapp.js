/**
 * Envoi au client par WhatsApp : numéro, message et lien wa.me.
 * Sans aucune dépendance (testé par whatsapp.test.js : npm test).
 */
export const DEFAULT_COUNTRY_CODE = '221';
export const INVALID_NUMBER = 'Numéro invalide, corrige-le avant d\'envoyer';
export const DEFAULT_TEMPLATE =
  'Bonjour {client}, merci pour votre achat chez {boutique} ! Voici votre {type} n° {numero} d\'un montant de {total} : {lien}';
export const TEMPLATE_VARS = ['client', 'boutique', 'type', 'numero', 'total', 'lien'];

/**
 * Pays reconnus.
 *   len   : longueur(s) du numéro après l'indicatif
 *   local : numéro tapé sans indicatif (quand c'est l'indicatif par défaut)
 *   trunk : le 0 du début disparaît à l'international
 */
export const COUNTRIES = {
  221: { name: 'Sénégal', len: [9], local: /^[73]\d{8}$/ },
  225: { name: "Côte d'Ivoire", len: [10], local: /^(0[157]|2[157])\d{8}$/ },
  223: { name: 'Mali', len: [8], local: /^[2-9]\d{7}$/ },
  226: { name: 'Burkina Faso', len: [8], local: /^[0-7]\d{7}$/ },
  228: { name: 'Togo', len: [8], local: /^[279]\d{7}$/ },
  229: { name: 'Bénin', len: [10], local: /^01\d{8}$/ },
  227: { name: 'Niger', len: [8], local: /^[289]\d{7}$/ },
  224: { name: 'Guinée', len: [9], local: /^[67]\d{8}$/ },
  245: { name: 'Guinée-Bissau', len: [9], local: /^9\d{8}$/ },
  222: { name: 'Mauritanie', len: [8], local: /^[2-4]\d{7}$/ },
  220: { name: 'Gambie', len: [7], local: /^[2-9]\d{6}$/ },
  237: { name: 'Cameroun', len: [9], local: /^[26]\d{8}$/ },
  241: { name: 'Gabon', len: [8], local: /^0?[1-7]\d{7}$/, trunk: true },
  242: { name: 'Congo', len: [9], local: /^0[4-6]\d{7}$/ },
  243: { name: 'RD Congo', len: [9], local: /^0?[89]\d{8}$/, trunk: true },
  235: { name: 'Tchad', len: [8], local: /^[2-9]\d{7}$/ },
  236: { name: 'Centrafrique', len: [8], local: /^[2-7]\d{7}$/ },
  212: { name: 'Maroc', len: [9], local: /^0?[5-7]\d{8}$/, trunk: true },
  33: { name: 'France', len: [9], local: /^0?[1-9]\d{8}$/, trunk: true },
};
const CODES = Object.keys(COUNTRIES).sort((a, b) => b.length - a.length);

// Numéro complet (indicatif compris) cohérent avec son pays ; null si pays inconnu
function checkInternational(digits) {
  const code = CODES.find((c) => digits.startsWith(c));
  if (!code) return null;
  const rest = digits.slice(code.length);
  if (code === '221') return COUNTRIES[221].local.test(rest);
  return COUNTRIES[code].len.includes(rest.length);
}

/**
 * Numéro prêt pour wa.me (chiffres seuls, indicatif compris), ou null s'il
 * est invalide ou ambigu : on ne devine jamais un destinataire.
 */
export function formatWhatsAppNumber(raw, defaultCode = DEFAULT_COUNTRY_CODE) {
  const text = String(raw ?? '').trim();
  if (!text || /[^\d\s+().\-‐-―]/.test(text) || /.\+/.test(text.replace(/^[\s(]+/, ''))) return null;
  const hasPlus = text.includes('+');
  let d = text.replace(/\D/g, '');
  const explicit = hasPlus || d.startsWith('00');
  if (!hasPlus && d.startsWith('00')) d = d.slice(2);

  if (explicit) {
    if (!/^[1-9]\d{7,14}$/.test(d)) return null;
    return checkInternational(d) === false ? null : d;
  }

  // Numéro local : d'abord le pays par défaut, puis le Sénégal
  const code = String(defaultCode || DEFAULT_COUNTRY_CODE);
  const country = COUNTRIES[code];
  if (country?.local.test(d)) return code + (country.trunk ? d.replace(/^0/, '') : d);
  if (COUNTRIES[221].local.test(d)) return `221${d}`;

  // Indicatif déjà présent, sans + ni 00 : gardé si le pays est reconnu
  if (checkInternational(d) === true) return d;
  return null;
}

/** Message rempli. Nom vide : « Bonjour, … ». Le lien est toujours présent. */
export function buildMessage(template, vars) {
  let t = String(template || '').trim() || DEFAULT_TEMPLATE;
  if (!t.includes('{lien}')) t += ' {lien}';
  const name = String(vars.client || '').trim();
  if (!name) t = t.replace(/[ \t]*\{client\}/g, '');
  // Un seul passage : un nom qui contiendrait « {lien} » n'est pas remplacé
  return t.replace(/\{(\w+)\}/g, (all, k) => (TEMPLATE_VARS.includes(k) ? String(k === 'client' ? name : vars[k] ?? '') : all))
    .replace(/[  ]/g, ' ');
}

export const whatsAppUrl = (number, message) => `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
