import { useEffect, useMemo, useRef, useState } from 'react';
import { challengeSeries, fmtN } from '../utils/calc';
import { money, useAmountsHidden } from '../utils/amountPrivacy';
import { unitNoun } from './ChallengeCard';

/*
 * Évolution des challenges en cours : cumul réalisé jour par jour (trait
 * plein or) comparé au rythme idéal pour réussir (pointillés bleus).
 * Couleurs vérifiées (daltonisme, contraste) ; l'identité des lignes ne
 * repose pas que sur la couleur : trait plein / pointillés + légende.
 */
const REAL = '#8A6210';
const IDEAL = '#2F6FC4';
const H = 220;
const M = { top: 18, right: 14, bottom: 28, left: 52 };

const dateShort = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 });

// Graduations « rondes » entre min et max
function ticks(min, max, count = 4) {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) || raw;
  const out = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

export default function ChallengeEvolution({ items, sales, ads }) {
  const [hidden] = useAmountsHidden();
  const [selected, setSelected] = useState(items[0]?.challenge.id);
  const [hover, setHover] = useState(null);
  const [width, setWidth] = useState(600);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!items.some((i) => i.challenge.id === selected)) setSelected(items[0]?.challenge.id);
  }, [items, selected]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const item = items.find((i) => i.challenge.id === selected) || items[0];
  const series = useMemo(() => (item ? challengeSeries(item.challenge, sales, ads) : null), [item, sales, ads]);
  useEffect(() => setHover(null), [selected]);

  if (!item || !series) return null;
  const { challenge, progress: pr } = item;
  const isMoney = pr.unit === 'money';
  const val = (n) => (isMoney ? money(Math.round(n)) : `${fmtN(Math.round(n))} ${unitNoun(challenge, Math.round(n))}`.trim());
  const { points, totalDays, target } = series;
  const last = points[points.length - 1];

  // Échelles
  const w = width - M.left - M.right;
  const h = H - M.top - M.bottom;
  const values = points.map((p) => p.value);
  const yMax = Math.max(target, ...values, 1) * 1.08;
  const yMin = Math.min(0, ...values);
  const x = (i) => M.left + (totalDays > 1 ? (i / (totalDays - 1)) * w : w / 2);
  const y = (v) => M.top + h - ((v - yMin) / (yMax - yMin)) * h;
  const yTicks = ticks(yMin, yMax / 1.08);

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const area = points.length ? `${line}L${x(points.length - 1).toFixed(1)},${y(0).toFixed(1)}L${x(0).toFixed(1)},${y(0).toFixed(1)}Z` : '';
  const idealStart = target / totalDays;

  // Écart avec le rythme idéal aujourd'hui
  const diff = last ? last.value - last.ideal : 0;
  let verdict = null;
  if (last) {
    if (pr.isBudget) {
      verdict = diff <= 0
        ? { good: true, text: `Sous le rythme de dépense : ${val(-diff)} de marge.` }
        : { good: false, text: `Au-dessus du rythme de dépense de ${val(diff)}.` };
    } else {
      verdict = diff >= 0
        ? { good: true, text: `En avance de ${val(diff)} sur le rythme idéal.` }
        : { good: false, text: `En retard de ${val(-diff)} sur le rythme idéal.` };
    }
  }

  const pick = (clientX) => {
    const rect = boxRef.current.getBoundingClientRect();
    const px = clientX - rect.left;
    const i = totalDays > 1 ? Math.round(((px - M.left) / w) * (totalDays - 1)) : 0;
    setHover(Math.max(0, Math.min(points.length - 1, i)));
  };
  const onKey = (e) => {
    if (!points.length) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const cur = hover ?? points.length - 1;
      setHover(Math.max(0, Math.min(points.length - 1, cur + (e.key === 'ArrowRight' ? 1 : -1))));
    } else if (e.key === 'Escape') setHover(null);
  };
  const hp = hover != null ? points[hover] : null;
  const tipLeft = hp ? Math.min(Math.max(x(hover) - 90, 4), width - 184) : 0;

  const summary = last
    ? `${challenge.title} : ${val(last.value)} réalisés au ${dateShort(last.date)}, pour un rythme idéal de ${val(last.ideal)} et un objectif de ${val(target)}.`
    : `${challenge.title} : pas encore commencé.`;

  return (
    <section className="nc-evo card" aria-labelledby="nc-evo-title">
      <div className="nc-evo-head">
        <div>
          <h2 id="nc-evo-title" className="nc-evo-title">Évolution</h2>
          <p className="nc-evo-sub">Où tu en es jour après jour, comparé au rythme idéal pour réussir.</p>
        </div>
        <div className="nc-evo-legend" aria-hidden="true">
          <span><i className="nc-evo-key nc-evo-key--real" /> Réalisé</span>
          <span><i className="nc-evo-key nc-evo-key--ideal" /> Rythme idéal</span>
        </div>
      </div>

      {items.length > 1 && (
        <div className="nc-chips nc-evo-chips" role="group" aria-label="Challenge affiché">
          {items.map(({ challenge: c }) => (
            <button key={c.id} type="button" className={`nc-chip${c.id === challenge.id ? ' on' : ''}`} aria-pressed={c.id === challenge.id} onClick={() => setSelected(c.id)}>
              {c.title}
            </button>
          ))}
        </div>
      )}

      {verdict && (
        <p className={`nc-evo-verdict ${verdict.good ? 'is-good' : 'is-late'}`}>
          <i className={`ti ${verdict.good ? 'ti-trending-up' : 'ti-alert-triangle'}`} aria-hidden="true" />
          <span><strong>{challenge.title}</strong> · {verdict.text}</span>
        </p>
      )}

      <div
        ref={boxRef}
        className="nc-evo-chart"
        tabIndex={0}
        role="img"
        aria-label={`${summary} Flèches gauche et droite pour parcourir les jours.`}
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setHover(null)}
        onKeyDown={onKey}
        onBlur={() => setHover(null)}
      >
        <svg width={width} height={H} viewBox={`0 0 ${width} ${H}`} aria-hidden="true" focusable="false">
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} className={t === 0 ? 'nc-evo-base' : 'nc-evo-grid'} />
              <text x={M.left - 8} y={y(t)} className="nc-evo-axis" textAnchor="end" dominantBaseline="middle">
                {isMoney && hidden ? '•••' : compact.format(t)}
              </text>
            </g>
          ))}
          <text x={M.left} y={H - 8} className="nc-evo-axis" textAnchor="start">{dateShort(challenge.startDate)}</text>
          <text x={width - M.right} y={H - 8} className="nc-evo-axis" textAnchor="end">{dateShort(challenge.endDate)}</text>

          {/* Rythme idéal : du 1er au dernier jour, jusqu'à la cible */}
          <line x1={x(0)} y1={y(idealStart)} x2={x(totalDays - 1)} y2={y(target)} stroke={IDEAL} strokeWidth="2" strokeDasharray="6 5" strokeLinecap="round" />
          <circle cx={x(totalDays - 1)} cy={y(target)} r="4" fill={IDEAL} stroke="#ffffff" strokeWidth="2" />

          {points.length > 0 && (
            <>
              <path d={area} fill={REAL} opacity="0.12" />
              <path d={line} fill="none" stroke={REAL} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              <circle cx={x(points.length - 1)} cy={y(last.value)} r="5" fill={REAL} stroke="#ffffff" strokeWidth="2" />
            </>
          )}

          {hp && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + h} className="nc-evo-cross" />
              <circle cx={x(hover)} cy={y(hp.ideal)} r="4" fill={IDEAL} stroke="#ffffff" strokeWidth="2" />
              <circle cx={x(hover)} cy={y(hp.value)} r="5" fill={REAL} stroke="#ffffff" strokeWidth="2" />
            </g>
          )}
        </svg>

        {hp && (
          <div className="nc-evo-tip" style={{ left: tipLeft }} role="status">
            <div className="nc-evo-tip-date">{dateShort(hp.date)}</div>
            <div><i className="nc-evo-key nc-evo-key--real" aria-hidden="true" /> Réalisé <strong>{val(hp.value)}</strong></div>
            <div><i className="nc-evo-key nc-evo-key--ideal" aria-hidden="true" /> Idéal <strong>{val(hp.ideal)}</strong></div>
          </div>
        )}
        {!last && <div className="nc-evo-empty">Commence le {dateShort(challenge.startDate)}.</div>}
      </div>

      <div className="nc-evo-foot">
        <span>Objectif : <strong>{val(target)}</strong></span>
        {last && <span>Au {dateShort(last.date)} : <strong>{val(last.value)}</strong></span>}
      </div>

      {points.length > 0 && (
        <details className="nc-evo-table">
          <summary>Voir les chiffres jour par jour</summary>
          <div className="nc-evo-table-scroll">
            <table>
              <thead><tr><th scope="col">Jour</th><th scope="col">Réalisé (cumul)</th><th scope="col">Rythme idéal</th></tr></thead>
              <tbody>
                {[...points].reverse().map((p) => (
                  <tr key={p.date}><td>{dateShort(p.date)}</td><td>{val(p.value)}</td><td>{val(p.ideal)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
