import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import * as api from '../services/api';
import { fmt, fmtN } from '../utils/calc';
import { TYPE_LABELS, documentTitle, downloadPublicPdf } from '../utils/publicDocument';
import '../styles/public-document.css';

const dateFr = (iso) => (iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const pct = (n) => `${String(Number(n)).replace('.', ',')} %`;

/**
 * Document d'un client, ouvert depuis un lien (WhatsApp…), sans connexion.
 * Toutes les données viennent de get_public_document : rien d'autre du
 * compte n'est accessible.
 */
export default function PublicDocument() {
  const { token } = useParams();
  const [state, setState] = useState({ status: 'loading', doc: null });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', doc: null });
    api.getPublicDocument(token)
      .then((doc) => { if (alive) setState(doc ? { status: 'ok', doc } : { status: 'gone', doc: null }); })
      .catch(() => { if (alive) setState({ status: 'error', doc: null }); });
    return () => { alive = false; };
  }, [token, attempt]);

  // Titre de l'onglet, et page absente des moteurs de recherche
  useEffect(() => {
    const previous = document.title;
    document.title = state.doc ? documentTitle(state.doc) : 'Document — Margee+';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => { document.title = previous; meta.remove(); };
  }, [state.doc]);

  const download = async () => {
    setErr(''); setBusy(true);
    try { await downloadPublicPdf(state.doc); } catch { setErr("Le PDF n'a pas pu être créé. Réessaie."); } finally { setBusy(false); }
  };

  const d = state.doc;
  return (
    <div className="pd">
      <main className="pd-main">
        {state.status === 'loading' && <p className="pd-wait" role="status">Chargement du document…</p>}

        {state.status === 'gone' && (
          <div className="pd-msg">
            <i className="ti ti-file-off" aria-hidden="true" />
            <h1>Ce document n'est plus disponible</h1>
            <p>Le lien a été désactivé ou n'est pas correct. Demande un nouveau lien à la boutique.</p>
          </div>
        )}

        {state.status === 'error' && (
          <div className="pd-msg">
            <i className="ti ti-wifi-off" aria-hidden="true" />
            <h1>Connexion impossible</h1>
            <p>Vérifie ta connexion internet, puis réessaie.</p>
            <button type="button" className="pd-btn" onClick={() => setAttempt((n) => n + 1)}><i className="ti ti-refresh" aria-hidden="true" /> Réessayer</button>
          </div>
        )}

        {d && (
          <article className="pd-doc">
            <header className="pd-head">
              {d.shop.logo && <img className="pd-logo" src={d.shop.logo} alt="" />}
              <div>
                <div className="pd-shop">{d.shop.name}</div>
                <h1 className="pd-type">{TYPE_LABELS[d.type]} n° {d.number}</h1>
              </div>
            </header>

            <dl className="pd-infos">
              <div><dt>Date</dt><dd>{dateFr(d.date)}</dd></div>
              {d.due_date && <div><dt>{d.type === 'quote' ? "Valable jusqu'au" : 'Échéance'}</dt><dd>{dateFr(d.due_date)}</dd></div>}
              <div><dt>Client</dt><dd>{d.client_name || 'Client'}</dd></div>
              {d.status === 'paid' && <div><dt>Statut</dt><dd className="pd-paid"><i className="ti ti-circle-check" aria-hidden="true" /> Payée{d.paid_at ? ` le ${dateFr(d.paid_at)}` : ''}</dd></div>}
              {d.status === 'cancelled' && <div><dt>Statut</dt><dd className="pd-cancelled"><i className="ti ti-ban" aria-hidden="true" /> Annulée</dd></div>}
            </dl>

            <table className="pd-table">
              <thead><tr><th scope="col">Produit</th><th scope="col">Qté</th><th scope="col">Prix</th><th scope="col">Total</th></tr></thead>
              <tbody>
                {d.items.map((it, i) => (
                  <tr key={i}>
                    <td>{it.description}</td>
                    <td data-label="Qté">{fmtN(it.qty)}</td>
                    <td data-label="Prix">{fmt(it.unit_price)}</td>
                    <td data-label="Total">{fmt(it.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <dl className="pd-totals">
              {Number(d.delivery) > 0 && <div><dt>Frais de livraison</dt><dd>{fmt(d.delivery)}</dd></div>}
              {Number(d.discount_amount) > 0 && <div><dt>Sous-total</dt><dd>{fmt(d.subtotal)}</dd></div>}
              {Number(d.discount_amount) > 0 && <div><dt>Remise ({pct(d.discount_percent)})</dt><dd>- {fmt(d.discount_amount)}</dd></div>}
              {Number(d.tax_amount) > 0 && <div><dt>TVA ({pct(d.tax_rate)})</dt><dd>{fmt(d.tax_amount)}</dd></div>}
              <div className="pd-total"><dt>{d.type === 'receipt' ? 'Total payé' : Number(d.tax_amount) > 0 ? 'Total TTC' : 'Total'}</dt><dd>{fmt(d.total)}</dd></div>
            </dl>

            {(d.notes || (d.type === 'receipt' && d.shop.note)) && <p className="pd-notes">{d.notes || d.shop.note}</p>}

            <button type="button" className="pd-btn" onClick={download} disabled={busy}>
              <i className="ti ti-download" aria-hidden="true" /> {busy ? 'Préparation…' : 'Télécharger le PDF'}
            </button>
            {err && <p className="pd-err" role="alert">{err}</p>}
          </article>
        )}
      </main>
      <footer className="pd-foot"><Link to="/">Créé avec Margee+ · margeeplus.com</Link></footer>
    </div>
  );
}
