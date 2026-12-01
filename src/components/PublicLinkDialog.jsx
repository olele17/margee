import { useEffect, useState } from 'react';
import * as api from '../services/api';
import { TYPE_LABELS, publicLink } from '../utils/publicDocument';
import { StockModal } from './StockDialogs';
import '../styles/stock.css';

/**
 * Lien public d'un reçu, d'une facture ou d'un devis : copier, ouvrir,
 * ou désactiver (le jeton est régénéré, l'ancien lien ne marche plus).
 * target = { type: 'receipt' | 'quote' | 'invoice', id, number, token }
 */
export default function PublicLinkDialog({ target, onClose, onRotated }) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => { setConfirm(false); setMsg(''); setErr(''); }, [target?.id]);
  if (!target) return null;
  const link = publicLink(target.token);

  const copy = async () => {
    setErr('');
    try { await navigator.clipboard.writeText(link); setMsg('Lien copié.'); } catch { setErr('Copie impossible : sélectionne le lien et copie-le.'); }
  };
  const rotate = async () => {
    setErr(''); setMsg(''); setBusy(true);
    try {
      const token = await api.rotatePublicLink(target.type, target.id);
      setConfirm(false);
      setMsg("Ancien lien désactivé : il ne marche plus. Voici le nouveau.");
      onRotated(token);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <StockModal open title={`Lien : ${TYPE_LABELS[target.type].toLowerCase()} ${target.number}`} icon="ti-link" onClose={onClose}>
      <p className="confirm-message">Toute personne qui a ce lien peut voir ce document et télécharger son PDF. Elle ne voit rien d'autre de ton compte.</p>
      <div className="field">
        <label htmlFor="pl-link">Lien du document</label>
        <input id="pl-link" readOnly value={link} onFocus={(e) => e.target.select()} />
      </div>
      {msg && <p className="pl-ok" role="status"><i className="ti ti-circle-check" aria-hidden="true" /> {msg}</p>}
      {err && <div className="stock-err" role="alert">{err}</div>}
      {confirm ? (
        <>
          <p className="confirm-message" style={{ marginTop: 14 }}>Le lien déjà envoyé au client ne marchera plus. Continuer ?</p>
          <div className="confirm-actions">
            <button type="button" className="btn btn-outline" onClick={() => setConfirm(false)}>Annuler</button>
            <button type="button" className="btn btn-danger" onClick={rotate} disabled={busy}>{busy ? 'Désactivation…' : 'Désactiver le lien'}</button>
          </div>
        </>
      ) : (
        <>
          <div className="pl-tools">
            <button type="button" className="btn btn-dark" onClick={copy}><i className="ti ti-copy" aria-hidden="true" /> Copier</button>
            <a className="btn btn-outline" href={link} target="_blank" rel="noopener noreferrer"><i className="ti ti-external-link" aria-hidden="true" /> Ouvrir</a>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(true)}><i className="ti ti-link-off" aria-hidden="true" /> Désactiver le lien</button>
          </div>
          <div className="confirm-actions"><button type="button" className="btn btn-outline" onClick={onClose}>Fermer</button></div>
        </>
      )}
    </StockModal>
  );
}
