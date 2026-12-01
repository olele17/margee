import { useState } from 'react';
import { buildReceiptPdf } from '../utils/receiptPdf';
import { buildDocumentPdf } from '../utils/documentPdf';

// Téléphone ou tablette qui sait partager un fichier PDF ? (vérifié une fois)
let supported;
function canSharePdf() {
  if (supported === undefined) {
    try {
      const probe = new File([''], 'test.pdf', { type: 'application/pdf' });
      supported = window.matchMedia('(pointer: coarse)').matches
        && typeof navigator.share === 'function'
        && !!navigator.canShare?.({ files: [probe] });
    } catch { supported = false; }
  }
  return supported;
}

/**
 * « Partager le PDF » : ouvre le menu de partage du téléphone (WhatsApp,
 * Telegram, email…) avec le fichier. Absent si l'appareil ne le permet pas.
 * Passer `sale` (reçu) ou `doc` (facture, devis).
 */
export default function SharePdfButton({ account, sale, doc, icon = false, className = 'btn btn-outline' }) {
  const [err, setErr] = useState('');
  if (!canSharePdf()) return null;

  const number = sale ? sale.receiptNumber : doc.number;
  const share = async () => {
    setErr('');
    try {
      // Même PDF que « Télécharger » ; créé pendant le clic (exigé par iOS)
      const pdf = sale ? buildReceiptPdf(account, sale) : buildDocumentPdf(account, doc);
      const prefix = sale ? 'Recu' : doc.kind === 'quote' ? 'Devis' : 'Facture';
      const file = new File([pdf.output('blob')], `${prefix}_${number}.pdf`, { type: 'application/pdf' });
      // Fichier seul : avec un texte, certains téléphones oublient le fichier
      await navigator.share({ files: [file] });
    } catch (e) {
      if (e?.name !== 'AbortError') setErr('Partage impossible : télécharge le PDF puis envoie-le.');
    }
  };

  return (
    <>
      <button type="button" className={className} onClick={share} {...(icon ? { 'aria-label': `Partager le PDF ${number}`, title: 'Partager le PDF' } : {})}>
        <i className="ti ti-share" aria-hidden="true" />{!icon && ' Partager le PDF'}
      </button>
      {err && <span className="send-note" role="alert">{err}</span>}
    </>
  );
}
