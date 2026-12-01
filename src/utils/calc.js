export const fmt = (n) => Number(n || 0).toLocaleString('fr-FR') + ' Fr';
export const fmtN = (n) => Number(n || 0).toLocaleString('fr-FR');
export const today = () => new Date().toISOString().slice(0, 10);
export const thisMonth = () => new Date().toISOString().slice(0, 7);
export function prevMonthKey(m) {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export const monthLabel = (m) => {
  const [y, mo] = m.split('-');
  const names = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
  return `${names[parseInt(mo, 10) - 1]} ${y}`;
};

// Frais de livraison réellement à la charge du vendeur (non payés par le client)
export const selfPaidDelivery = (s) => (s.deliveryPaidByClient ? 0 : Number(s.deliveryCost || 0));

/**
 * CA du mois       = Σ (prix de vente × qté)
 * Coût produits     = Σ (coût de revient × qté)
 * Bénéfice brut     = CA − Coût produits
 * Bénéfice net      = Bénéfice brut − Pubs dépensées − Livraisons non payées par le client
 * ROI               = Bénéfice net cumulé / Argent investi cumulé
 */
export function computeStats(sales, ads, investments, month = null) {
  const inMonth = (dateStr) => !month || dateStr?.slice(0, 7) === month;

  const periodSales = sales.filter((s) => inMonth(s.date));
  const periodAds = ads.filter((a) => inMonth(a.date));

  const ca = periodSales.reduce((a, s) => a + s.qty * s.price, 0);
  const cost = periodSales.reduce((a, s) => a + s.qty * s.costPrice, 0);
  const grossProfit = ca - cost;
  const adSpend = periodAds.reduce((a, x) => a + Number(x.amount), 0);
  const deliveryCost = periodSales.reduce((a, s) => a + selfPaidDelivery(s), 0);
  const netProfit = grossProfit - adSpend - deliveryCost;
  const totalInvested = investments.reduce((a, i) => a + Number(i.amount), 0);
  const roi = totalInvested > 0 ? (netProfit / totalInvested) * 100 : 0;

  return { ca, cost, grossProfit, adSpend, deliveryCost, netProfit, totalInvested, roi, nbSales: periodSales.length };
}

/**
 * Dépenses générales de l'entreprise, hors Pubs/Investissements déjà suivis
 * ailleurs — classées en Actif (garde/crée de la valeur, ex: matériel, stock)
 * ou Passif (charge consommée sans valeur durable, ex: loyer, taxes).
 */
export function computeExpenseStats(expenses, month = null) {
  const inMonth = (dateStr) => !month || dateStr?.slice(0, 7) === month;
  const period = expenses.filter((e) => inMonth(e.date));
  const actif = period.filter((e) => e.type === 'actif').reduce((a, e) => a + Number(e.amount), 0);
  const passif = period.filter((e) => e.type === 'passif').reduce((a, e) => a + Number(e.amount), 0);
  return { actif, passif, total: actif + passif, count: period.length };
}

export function groupExpensesByMonth(expenses) {
  const months = {};
  expenses.forEach((e) => {
    const m = e.date.slice(0, 7);
    months[m] = months[m] || { actif: 0, passif: 0, count: 0 };
    if (e.type === 'actif') months[m].actif += Number(e.amount);
    else months[m].passif += Number(e.amount);
    months[m].count += 1;
  });
  return months;
}

export function groupByMonth(sales, ads) {
  const months = {};
  sales.forEach((s) => {
    const m = s.date.slice(0, 7);
    months[m] = months[m] || { ca: 0, cost: 0, nb: 0, ads: 0, delivery: 0 };
    months[m].ca += s.qty * s.price;
    months[m].cost += s.qty * s.costPrice;
    months[m].nb += s.qty;
    months[m].delivery += selfPaidDelivery(s);
  });
  ads.forEach((a) => {
    const m = a.date.slice(0, 7);
    months[m] = months[m] || { ca: 0, cost: 0, nb: 0, ads: 0, delivery: 0 };
    months[m].ads += Number(a.amount);
  });
  return months;
}

/* ══════════════════════════════════════════════════════════════════
   CHALLENGES : objectifs suivis automatiquement
   La progression n'est jamais saisie : elle est recalculée à chaque
   affichage à partir des ventes et des pubs de la période.
   ══════════════════════════════════════════════════════════════════ */

export const CHALLENGE_TYPES = {
  ca: { label: "Chiffre d'affaires à atteindre", short: "Chiffre d'affaires", unit: 'money', icon: 'ti-cash-banknote' },
  profit: { label: 'Bénéfice à atteindre', short: 'Bénéfice', unit: 'money', icon: 'ti-trending-up' },
  sales_count: { label: 'Nombre de ventes', short: 'Ventes', unit: 'count', icon: 'ti-receipt' },
  product_units: { label: "Ventes d'un produit précis", short: 'Ventes du produit', unit: 'count', icon: 'ti-package' },
  ad_budget: { label: 'Budget pub à ne pas dépasser', short: 'Budget pub', unit: 'money', icon: 'ti-speakerphone' },
  // Objectif libre : texte et unité au choix, progression saisie à la main
  custom: { label: 'Objectif libre (tu saisis tes avancées)', short: 'Objectif libre', unit: 'count', icon: 'ti-flag', manual: true },
};

/** Couvertures de couleur proposées (mêmes clés que la contrainte SQL). */
export const CHALLENGE_COVERS = {
  gold:   { label: 'Or',     bg: 'linear-gradient(135deg, #F3D48B 0%, #D4A03A 55%, #9A6B12 100%)', ink: '#14161C' },
  ink:    { label: 'Nuit',   bg: 'linear-gradient(135deg, #3A3F4B 0%, #14161C 70%)', ink: '#FFFFFF' },
  green:  { label: 'Vert',   bg: 'linear-gradient(135deg, #9ED9B0 0%, #2E8B57 60%, #1E5E3B 100%)', ink: '#FFFFFF' },
  blue:   { label: 'Bleu',   bg: 'linear-gradient(135deg, #A9CBF5 0%, #2F6FC4 60%, #1D4685 100%)', ink: '#FFFFFF' },
  rose:   { label: 'Rose',   bg: 'linear-gradient(135deg, #F7C2D2 0%, #D9507A 60%, #9C2C50 100%)', ink: '#FFFFFF' },
  violet: { label: 'Violet', bg: 'linear-gradient(135deg, #CDBAF2 0%, #7B4FD1 60%, #4E2C93 100%)', ink: '#FFFFFF' },
  orange: { label: 'Orange', bg: 'linear-gradient(135deg, #FBD0A6 0%, #E67A2E 60%, #A8501A 100%)', ink: '#FFFFFF' },
  teal:   { label: 'Turquoise', bg: 'linear-gradient(135deg, #A6E3DE 0%, #1F9C93 60%, #136B65 100%)', ink: '#FFFFFF' },
};

// Dates au format AAAA-MM-JJ (même référence que les ventes : today())
const _pad = (n) => String(n).padStart(2, '0');
const _iso = (d) => `${d.getFullYear()}-${_pad(d.getMonth() + 1)}-${_pad(d.getDate())}`;
const _parse = (s) => new Date(`${s}T00:00:00`);
export const daysBetweenIso = (a, b) => Math.round((_parse(b) - _parse(a)) / 86400000);

/** Raccourcis de période : semaine (lundi → dimanche) et mois (1er → dernier jour). */
export function periodPreset(kind, ref = today()) {
  const d = _parse(ref);
  if (kind === 'week') {
    const offset = (d.getDay() + 6) % 7; // lundi = 0
    const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { startDate: _iso(monday), endDate: _iso(sunday) };
  }
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return { startDate: _iso(first), endDate: _iso(last) };
}

/**
 * Progression d'un challenge.
 * - ca            : Σ (prix × quantité) des ventes de la période
 * - profit        : bénéfice net, même calcul que le tableau de bord
 *                   (CA − coût de revient − pubs − livraisons à ta charge)
 * - sales_count   : nombre de ventes (1 vente = 1 reçu)
 * - product_units : pièces vendues du produit choisi
 * - ad_budget     : pubs dépensées ; réussir = rester sous la cible
 * - custom        : somme des avancées saisies à la main dans la période
 * Statut calculé : upcoming | ongoing | success | failed
 */
export function computeChallengeProgress(challenge, sales, ads, products = [], now = today()) {
  const { type, startDate, endDate } = challenge;
  const target = Number(challenge.target) || 0;
  const inPeriod = (date) => date >= startDate && date <= endDate;
  const periodSales = sales.filter((s) => inPeriod(s.date));
  const periodAds = ads.filter((a) => inPeriod(a.date));

  let realized = 0;
  let productMissing = false;
  if (type === 'ca') realized = periodSales.reduce((a, s) => a + s.qty * s.price, 0);
  else if (type === 'profit') realized = computeStats(periodSales, periodAds, []).netProfit;
  else if (type === 'sales_count') realized = periodSales.length;
  else if (type === 'product_units') {
    productMissing = !products.some((p) => p.id === challenge.productId);
    realized = periodSales.filter((s) => s.productId === challenge.productId).reduce((a, s) => a + Number(s.qty), 0);
  } else if (type === 'ad_budget') realized = periodAds.reduce((a, x) => a + Number(x.amount), 0);
  else if (type === 'custom') realized = (challenge.entries || []).filter((e) => inPeriod(e.date)).reduce((a, e) => a + Number(e.amount), 0);

  const isBudget = type === 'ad_budget';
  const started = now >= startDate;
  const ended = now > endDate;
  const reached = isBudget ? false : realized >= target;
  const overBudget = isBudget && realized > target;

  let status;
  if (!started) status = 'upcoming';
  else if (isBudget) status = overBudget ? 'failed' : ended ? 'success' : 'ongoing';
  else status = reached ? 'success' : ended ? 'failed' : 'ongoing';

  const percent = target > 0 ? Math.max(0, (realized / target) * 100) : 0;
  const remaining = isBudget ? target - realized : Math.max(target - realized, 0);
  // Jours restants, aujourd'hui compris (0 si la période est finie)
  const daysLeft = ended ? 0 : started ? daysBetweenIso(now, endDate) + 1 : daysBetweenIso(startDate, endDate) + 1;
  const daysUntilStart = started ? 0 : daysBetweenIso(now, startDate);
  const totalDays = daysBetweenIso(startDate, endDate) + 1;
  // Rythme nécessaire par jour pour réussir (ou dépense max par jour pour le budget)
  const perDay = daysLeft > 0 ? Math.max(remaining, 0) / daysLeft : 0;

  return {
    realized, target, percent, remaining, daysLeft, daysUntilStart, totalDays, perDay,
    status, isBudget, productMissing, unit: CHALLENGE_TYPES[type]?.unit || 'money',
    unitLabel: type === 'custom' ? (challenge.unitLabel || '') : '',
  };
}

/**
 * Évolution d'un challenge jour par jour (graphique de la page Challenges).
 * points : du 1er jour à aujourd'hui (ou à la fin si terminé), avec
 *   value = cumul réalisé à la fin du jour, ideal = rythme régulier pour
 *   atteindre la cible le dernier jour (budget pub : dépense max régulière).
 * Même calcul que computeChallengeProgress, réparti par jour.
 */
export function challengeSeries(challenge, sales, ads, now = today()) {
  const { type, startDate, endDate } = challenge;
  const target = Number(challenge.target) || 0;
  const totalDays = daysBetweenIso(startDate, endDate) + 1;
  const last = now < endDate ? now : endDate;
  if (now < startDate) return { points: [], totalDays, target };

  const inPeriod = (d) => d >= startDate && d <= last;
  const byDay = new Map();
  const add = (d, v) => byDay.set(d, (byDay.get(d) || 0) + v);
  const daySales = sales.filter((x) => inPeriod(x.date));
  const dayAds = ads.filter((x) => inPeriod(x.date));
  if (type === 'ca') daySales.forEach((x) => add(x.date, x.qty * x.price));
  else if (type === 'sales_count') daySales.forEach((x) => add(x.date, 1));
  else if (type === 'product_units') daySales.filter((x) => x.productId === challenge.productId).forEach((x) => add(x.date, Number(x.qty)));
  else if (type === 'ad_budget') dayAds.forEach((x) => add(x.date, Number(x.amount)));
  else if (type === 'custom') (challenge.entries || []).filter((e) => inPeriod(e.date)).forEach((e) => add(e.date, Number(e.amount)));
  else if (type === 'profit') {
    // Bénéfice net du jour (même formule que le tableau de bord)
    const dates = new Set([...daySales.map((x) => x.date), ...dayAds.map((x) => x.date)]);
    dates.forEach((d) => add(d, computeStats(daySales.filter((x) => x.date === d), dayAds.filter((x) => x.date === d), []).netProfit));
  }

  const points = [];
  let cum = 0;
  const start = _parse(startDate);
  const n = daysBetweenIso(startDate, last) + 1;
  for (let i = 0; i < n; i++) {
    const d = _iso(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    cum += byDay.get(d) || 0;
    points.push({ date: d, value: cum, ideal: (target * (i + 1)) / totalDays });
  }
  return { points, totalDays, target };
}

/* ══════════════════════════════════════════════════════════════════
   QUOTA DE REÇUS DU PLAN
   Free : limite sur le TOTAL des reçus émis (sans durée).
   Plans payants : limite par MOIS (heure de Dakar).
   usage = [{ period: 'AAAA-MM-01', issued }] (reçus émis, suppressions
   de ventes non déduites : même règle que la fonction SQL record_sale).
   ══════════════════════════════════════════════════════════════════ */
export function computeReceiptQuota(plan, usage = [], now = new Date(), docsUsed = 0) {
  if (!plan || plan.receiptLimit == null) {
    return { limited: false, limit: null, used: 0, remaining: null, scope: null, reached: false, nearLimit: false, percent: 0 };
  }
  const monthly = !!plan.days;
  const currentMonth = now.toLocaleDateString('en-CA', { timeZone: 'Africa/Dakar' }).slice(0, 7);
  const used = usage
    .filter((u) => !monthly || String(u.period).slice(0, 7) === currentMonth)
    .reduce((a, u) => a + Number(u.issued || 0), 0)
    // Free : les factures et devis comptent aussi comme des essais
    + (monthly ? 0 : Number(docsUsed || 0));
  const limit = plan.receiptLimit;
  const remaining = Math.max(limit - used, 0);
  return {
    limited: true,
    limit,
    used,
    remaining,
    scope: monthly ? 'month' : 'total',
    reached: used >= limit,
    nearLimit: used < limit && used / limit >= 0.8,
    percent: Math.min((used / limit) * 100, 100),
  };
}

// ── STOCK ─────────────────────────────────────────────────────────
// Statut d'un produit suivi : rupture (≤ 0), stock bas (≤ seuil), en stock.
export const STOCK_STATUS = {
  out: { label: 'Rupture', badge: 'danger', rank: 0 },
  low: { label: 'Stock bas', badge: 'completed', rank: 1 },
  ok: { label: 'En stock', badge: 'success', rank: 2 },
};
export function stockStatus(p) {
  if (!p?.trackStock) return null;
  if (p.stockQty <= 0) return 'out';
  if (p.stockQty <= p.alertThreshold) return 'low';
  return 'ok';
}

export const STOCK_MOVE_TYPES = {
  initial: 'Stock initial',
  entree: 'Entrée',
  vente: 'Vente',
  annulation_vente: 'Vente annulée',
  ajustement: 'Ajustement',
};
export const STOCK_REASONS = {
  inventaire: 'Inventaire',
  perte: 'Perte',
  casse: 'Casse',
  vol: 'Vol',
  erreur: 'Erreur de saisie',
  cadeau: 'Cadeau',
  autre: 'Autre',
};

/**
 * Résumé du stock (produits suivis) :
 * valeur au coût d'achat = Σ stock × coût de revient,
 * valeur à la vente = Σ stock × prix, marge potentielle = différence.
 * Un stock négatif compte pour 0 dans les valeurs.
 */
export function stockSummary(products) {
  const tracked = products.filter((p) => p.trackStock);
  const sum = (f) => tracked.reduce((a, p) => a + Math.max(p.stockQty, 0) * f(p), 0);
  const costValue = sum((p) => p.costPrice);
  const saleValue = sum((p) => p.price);
  return {
    tracked: tracked.length,
    costValue,
    saleValue,
    margin: saleValue - costValue,
    out: tracked.filter((p) => stockStatus(p) === 'out').length,
    low: tracked.filter((p) => stockStatus(p) === 'low').length,
  };
}

/** Ventes moyennes par jour d'un produit sur les N derniers jours (aujourd'hui compris). */
export function avgDailySales(sales, productId, days = 30, now = today()) {
  const from = new Date(`${now}T12:00:00Z`);
  from.setUTCDate(from.getUTCDate() - (days - 1));
  const start = from.toISOString().slice(0, 10);
  const qty = sales.filter((s) => s.productId === productId && s.date >= start && s.date <= now)
    .reduce((a, s) => a + s.qty, 0);
  return qty / days;
}

/** Jours de stock restants = stock ÷ ventes moyennes par jour (null s'il n'y a eu aucune vente). */
export function stockDaysLeft(p, sales, now = today()) {
  const avg = avgDailySales(sales, p.id, 30, now);
  if (!avg) return null;
  return Math.max(0, Math.floor(Math.max(p.stockQty, 0) / avg));
}

/** Coût moyen pondéré (même formule que la base). */
export function weightedCost(stockQty, currentCost, qty, unitCost) {
  const base = Math.max(Number(stockQty) || 0, 0);
  const q = Number(qty) || 0;
  if (base + q <= 0) return Number(unitCost) || 0;
  return Math.round((base * Number(currentCost || 0) + q * Number(unitCost || 0)) / (base + q));
}
