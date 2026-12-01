import { useEffect, useState } from 'react';
import * as api from '../services/api';
import { fmtN, today } from '../utils/calc';
import { StockModal } from './StockDialogs';
import '../styles/stock.css';

const dateFr = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Avancées d'un objectif libre : ajouter (+) ou corriger (−) une valeur
 * datée dans la période du challenge, et revoir / supprimer l'historique.
 */
export default function ChallengeEntriesDialog({ challenge, accountId, onClose, onDone }) {
  const maxDate = challenge ? (today() < challenge.endDate ? today() : challenge.endDate) : today();
  const [sign, setSign] = useState(1);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(maxDate);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [confirmId, setConfirmId] = useState(null);

  useEffect(() => {
    setSign(1); setAmount(''); setNote(''); setErr(''); setConfirmId(null);
    setDate(challenge ? (today() < challenge.endDate ? today() : challenge.endDate) : today());
  }, [challenge?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!challenge) return null;
  const unit = challenge.unitLabel || '';
  const notStarted = today() < challenge.startDate;
  const entries = [...(challenge.entries || [])].reverse(); // plus récentes d'abord
  const total = (challenge.entries || [])
    .filter((e) => e.date >= challenge.startDate && e.date <= challenge.endDate)
    .reduce((a, e) => a + e.amount, 0);

  const run = async (fn) => {
    setErr(''); setBusy(true);
    try { onDone(await fn()); return true; } catch (e) { setErr(e.message); return false; } finally { setBusy(false); }
  };

  const submit = async (e) => {
    e.preventDefault();
    const n = Number(amount);
    if (!amount || !Number.isInteger(n) || n <= 0) { setErr('Indique un nombre entier supérieur à 0.'); return; }
    if (!date || date < challenge.startDate || date > maxDate) { setErr('Choisis une date dans la période du challenge, pas dans le futur.'); return; }
    const ok = await run(() => api.addChallengeEntry(accountId, challenge.id, { amount: sign * n, date, note }));
    if (ok) { setAmount(''); setNote(''); setSign(1); }
  };

  const remove = (id) => run(() => api.deleteChallengeEntry(accountId, id)).then(() => setConfirmId(null));

  return (
    <StockModal open title={challenge.title} icon="ti-flag" onClose={onClose} wide>
      <p className="confirm-message">
        Total : <strong>{fmtN(total)} {unit}</strong> sur {fmtN(challenge.target)} {unit}.
      </p>

      {notStarted ? (
        <p className="nc-hint"><i className="ti ti-info-circle" aria-hidden="true" /> Ce challenge commence le {dateFr(challenge.startDate)} : tu pourras saisir tes avancées à partir de cette date.</p>
      ) : (
        <form className="stock-form" onSubmit={submit} noValidate>
          <div className="nc-chips" role="group" aria-label="Type d'avancée">
            <button type="button" className={`nc-chip${sign === 1 ? ' on' : ''}`} aria-pressed={sign === 1} onClick={() => setSign(1)}>
              <i className="ti ti-plus" aria-hidden="true" /> Ajouter
            </button>
            <button type="button" className={`nc-chip${sign === -1 ? ' on' : ''}`} aria-pressed={sign === -1} onClick={() => setSign(-1)}>
              <i className="ti ti-minus" aria-hidden="true" /> Corriger (retirer)
            </button>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ce-amount">{sign === 1 ? 'Combien en plus ?' : 'Combien en moins ?'} {unit && `(${unit})`} *</label>
              <input id="ce-amount" type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Ex : 15" />
            </div>
            <div className="field">
              <label htmlFor="ce-date">Date *</label>
              <input id="ce-date" type="date" min={challenge.startDate} max={maxDate} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="field" style={{ gridColumn: '1/-1' }}>
              <label htmlFor="ce-note">Note (facultatif)</label>
              <input id="ce-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : vidéo du live de samedi" />
            </div>
          </div>
          {err && <div className="stock-err" role="alert">{err}</div>}
          <div className="confirm-actions">
            <button type="button" className="btn btn-outline" onClick={onClose}>Fermer</button>
            <button type="submit" className="btn btn-dark" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
          </div>
        </form>
      )}

      <h3 className="nc-entries-title">Historique</h3>
      {entries.length === 0 ? (
        <p className="nc-entries-empty">Aucune avancée pour l'instant.</p>
      ) : (
        <ul className="nc-entries">
          {entries.map((en) => {
            const outside = en.date < challenge.startDate || en.date > challenge.endDate;
            return (
              <li key={en.id} className={outside ? 'is-outside' : ''}>
                <span className={`nc-entry-amount ${en.amount < 0 ? 'is-neg' : 'is-pos'}`}>{en.amount > 0 ? '+' : '−'}{fmtN(Math.abs(en.amount))}</span>
                <span className="nc-entry-main">
                  <span className="nc-entry-date">{dateFr(en.date)}{outside && ' · hors période (non comptée)'}</span>
                  {en.note && <span className="nc-entry-note">{en.note}</span>}
                </span>
                {confirmId === en.id ? (
                  <span className="nc-entry-confirm">
                    <button type="button" className="btn btn-danger btn-sm" onClick={() => remove(en.id)} disabled={busy}>Supprimer</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmId(null)}>Non</button>
                  </span>
                ) : (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmId(en.id)} aria-label={`Supprimer l'avancée du ${dateFr(en.date)}`}>
                    <i className="ti ti-trash" aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {notStarted && (
        <div className="confirm-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Fermer</button></div>
      )}
      {notStarted && err && <div className="stock-err" role="alert">{err}</div>}
    </StockModal>
  );
}
