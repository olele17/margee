/**
 * Aperçu d'un document dans WhatsApp, Telegram, Facebook…
 * Ces robots n'exécutent pas le JavaScript : vercel.json leur sert cette
 * petite page avec les balises Open Graph. Les clients, eux, reçoivent
 * la page normale de l'application.
 * Lecture uniquement par get_public_document (même règle que la page) ;
 * l'aperçu ne contient ni le nom du client ni les montants.
 * URL et clé publiable : valeurs publiques, comme dans .env.production.
 */
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://loxzhywclzlpgrdzjhkp.supabase.co';
const SUPABASE_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_rP4Qf5fMDdCdCZlQm77szQ_-r_jDAvS';
const SITE = 'https://www.margeeplus.com';
const LABELS = { receipt: 'Reçu', quote: 'Devis', invoice: 'Facture' };
const TOKEN = /^[0-9a-f]{64}$/;

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);

export default async function handler(req, res) {
  const token = String(req.query?.token || '');
  const valid = TOKEN.test(token);
  let doc = null;
  if (valid) {
    try {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_public_document`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_token: token }),
      });
      if (r.ok) doc = await r.json();
    } catch { /* aperçu générique */ }
  }
  const title = doc ? `${LABELS[doc.type]} n° ${doc.number} — ${doc.shop.name}` : 'Document — Margee+';
  const desc = doc ? 'Ouvre le lien pour voir le document et télécharger le PDF.' : "Ce document n'est plus disponible.";
  const path = valid ? `/d/${token}` : '/';

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.status(200).send(`<!DOCTYPE html>
<html lang="fr" prefix="og: https://ogp.me/ns#">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="robots" content="noindex, nofollow">
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Margee+">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:image" content="${SITE}/icons/pwa-512.png">
<meta property="og:image:width" content="512">
<meta property="og:image:height" content="512">
<meta name="twitter:card" content="summary">
</head>
<body>
<p><a href="${path}?v=1">${esc(title)}</a></p>
<script>location.replace('${path}?v=1');</script>
</body>
</html>`);
}
