import { useState } from 'react';
import * as api from '../services/api';
import { fmt } from '../utils/calc';
import { TYPE_LABELS, publicLink } from '../utils/publicDocument';
import { INVALID_NUMBER, buildMessage, formatWhatsAppNumber, whatsAppUrl } from '../utils/whatsapp';
import { StockModal } from './StockDialogs';
import '../styles/stock.css';

const ON_DOC = { receipt: 'la vente', quote: 'le devis', invoice: 'la facture' };

/** Vente ou facture / devis → ce dont l'envoi a besoin */
export const receiptTarget = (s) => ({
  type: 'receipt', id: s.id, number: s.receiptNumber, token: s.publicToken,
  clientName: s.clientName, clientPhone: s.clientPhone, sentAt: s.sentAt,
  // Même total que sur le reçu : la livraison compte si le client l'a payée
  total: s.qty * s.price + (s.deliveryPaidByClient ? Number(s.deliveryCost) || 0 : 0),
});
export const documentTarget = (d) => ({
  type: d.kind, id: d.id, number: d.number, token: d.publicToken,
  clientName: d.clientName, clientPhone: d.clientPhone, sentAt: d.sentAt, total: d.total,
});

/** Trace du dernier clic d'envoi (pas une confirmation de lecture) */
export function SentBadge({ sentAt }) {
  if (!sentAt) return null;
  const d = new Date(sentAt);
  return (
    <span className="sent-badge" title={`Envoi lancé sur WhatsApp le ${d.toLocaleString('fr-FR')}. Ce n'est pas une confirmation de lecture.`}>
      <i className="ti ti-brand-whatsapp" aria-hidden="true" /> Envoyé le {d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}
    </span>
  );
}

// Ouvre WhatsApp dans un nouvel onglet (sur téléphone : l'application)
function openTab(url) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Bouton « Envoyer sur WhatsApp ».
 * icon    : bouton rond sans texte (listes)
 * onChange({ clientPhone?, sentAt? }) : appelé après l'enregistrement
 */
export default function SendToClient({ target, account, onChange, icon = false, className = 'btn btn-primary' }) {
  const [ask, setAsk] = useState(false);
  const [phone, setPhone] = useState('');
  const [keep, setKeep] = useState(true);
  const [err, setErr] = useState('');   // dans la fenêtre
  const [note, setNote] = useState(''); // après l'envoi

  if (!target?.token) return null;
  const code = account?.defaultCountryCode;

  const send = async (number, newPhone) => {
    const message = buildMessage(account?.whatsappTemplate, {
      client: target.clientName,
      boutique: account?.businessName || '',
      type: TYPE_LABELS[target.type].toLowerCase(),
      numero: target.number,
      total: fmt(target.total),
      lien: publicLink(target.token),
    });
    // Ouvert tout de suite, pendant le clic : sinon le navigateur bloque l'onglet
    openTab(whatsAppUrl(number, message));
    setNote('');
    const patch = {};
    const failed = [];
    if (newPhone) {
      try { patch.clientPhone = await api.setClientPhone(target.type, target.id, newPhone); } catch { failed.push("le numéro n'a pas pu être enregistré"); }
    }
    try { patch.sentAt = await api.markDocumentSent(target.type, target.id); } catch { failed.push("la date d'envoi n'a pas pu être enregistrée"); }
    if (failed.length) setNote(`WhatsApp est ouvert, mais ${failed.join(' et ')}.`);
    if (Object.keys(patch).length) onChange?.(patch);
  };

  const start = () => {
    setNote('');
    const saved = String(target.clientPhone || '').trim();
    const number = formatWhatsAppNumber(saved, code);
    if (number) { send(number); return; }
    setPhone(saved); setKeep(true); setErr(saved ? `${INVALID_NUMBER}.` : ''); setAsk(true);
  };

  const submit = (e) => {
    e.preventDefault();
    const clean = phone.replace(/[  ]/g, ' ').replace(/[‐-―]/g, '-').trim();
    if (!clean) { setErr('Indique le numéro du client.'); return; }
    const number = formatWhatsAppNumber(clean, code);
    if (!number) { setErr(`${INVALID_NUMBER}.`); return; }
    setAsk(false);
    send(number, keep ? clean : null);
  };

  const label = `Envoyer sur WhatsApp : ${TYPE_LABELS[target.type].toLowerCase()} ${target.number}`;
  return (
    <>
      {icon ? (
        <button type="button" className={`${className} wa-btn wa-btn--icon`} onClick={start} aria-label={label} title="Envoyer sur WhatsApp">
          <i className="ti ti-brand-whatsapp" aria-hidden="true" />
        </button>
      ) : (
        <button type="button" className={`${className} wa-btn`} onClick={start}>
          <i className="ti ti-brand-whatsapp" aria-hidden="true" /> Envoyer sur WhatsApp
        </button>
      )}
      {note && <span className="send-note" role="alert">{note}</span>}

      <StockModal open={ask} title="Numéro WhatsApp du client" icon="ti-brand-whatsapp" onClose={() => setAsk(false)}>
        <form className="stock-form" onSubmit={submit} noValidate>
          <p className="confirm-message">Pour un client hors de ton pays, commence par l'indicatif, par exemple +225.</p>
          <div className="field">
            <label htmlFor="wa-phone">Numéro *</label>
            <input id="wa-phone" type="tel" inputMode="tel" autoComplete="off" maxLength={40} value={phone} onChange={(e) => { setPhone(e.target.value); setErr(''); }} placeholder="77 123 45 67" aria-invalid={!!err} />
          </div>
          <label className="wa-keep">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            Enregistrer ce numéro sur {ON_DOC[target.type]}
          </label>
          {err && <div className="stock-err" role="alert">{err}</div>}
          <div className="confirm-actions">
            <button type="button" className="btn btn-outline" onClick={() => setAsk(false)}>Annuler</button>
            <button type="submit" className="btn btn-dark wa-btn"><i className="ti ti-brand-whatsapp" aria-hidden="true" /> Envoyer</button>
          </div>
        </form>
      </StockModal>
    </>
  );
}
