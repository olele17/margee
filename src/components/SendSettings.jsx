import { useRef } from 'react';
import { COUNTRIES, DEFAULT_TEMPLATE, TEMPLATE_VARS, buildMessage } from '../utils/whatsapp';

const VAR_LABELS = {
  client: 'Nom du client', boutique: 'Ta boutique', type: 'Reçu, facture ou devis',
  numero: 'Numéro', total: 'Montant', lien: 'Lien du document',
};
const COUNTRY_LIST = Object.entries(COUNTRIES).sort((a, b) => a[1].name.localeCompare(b[1].name, 'fr'));

/**
 * Paramètres → « Envoi au client » : modèle du message WhatsApp (aperçu en
 * direct) et indicatif pays. Enregistré avec le reste de la page.
 */
export default function SendSettings({ template, onTemplate, code, onCode, businessName }) {
  const areaRef = useRef(null);
  const text = template.trim();
  const unknown = [...new Set([...template.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).filter((v) => !TEMPLATE_VARS.includes(v)))];
  const preview = buildMessage(template, {
    client: 'Fatou', boutique: businessName || 'Ta boutique', type: 'reçu', numero: 'ES-2026-0001',
    total: '15 000 Fr', lien: `${window.location.host}/d/…`,
  });

  // Insère la variable à l'endroit du curseur
  const insert = (name) => {
    const el = areaRef.current;
    const start = el?.selectionStart ?? template.length;
    const end = el?.selectionEnd ?? template.length;
    const tag = `{${name}}`;
    const next = (template.slice(0, start) + tag + template.slice(end)).slice(0, 1000);
    onTemplate(next);
    setTimeout(() => { el?.focus(); el?.setSelectionRange(start + tag.length, start + tag.length); }, 0);
  };

  return (
    <section className="card send-set" style={{ marginBottom: 18 }} aria-labelledby="send-set-title">
      <div className="form-card-title" id="send-set-title" style={{ marginBottom: 4 }}><i className="ti ti-brand-whatsapp" /> Envoi au client</div>
      <p className="send-set-sub">Le message prêt à envoyer quand tu appuies sur « Envoyer sur WhatsApp ». Pense à enregistrer.</p>

      <div className="field">
        <label htmlFor="send-template">Message</label>
        <textarea id="send-template" ref={areaRef} rows={4} maxLength={1000} value={template} onChange={(e) => onTemplate(e.target.value)} placeholder={DEFAULT_TEMPLATE} aria-describedby="send-help" />
      </div>
      <div className="send-vars" role="group" aria-label="Insérer une variable dans le message">
        {TEMPLATE_VARS.map((v) => (
          <button key={v} type="button" className="send-var" onClick={() => insert(v)} title={VAR_LABELS[v]} aria-label={`Insérer : ${VAR_LABELS[v]}`}>{`{${v}}`}</button>
        ))}
      </div>
      <div id="send-help">
        {text && !text.includes('{lien}') && <p className="send-warn"><i className="ti ti-info-circle" aria-hidden="true" /> Sans {'{lien}'}, le lien du document sera ajouté à la fin du message.</p>}
        {unknown.length > 0 && <p className="send-warn"><i className="ti ti-alert-triangle" aria-hidden="true" /> Variable inconnue, envoyée telle quelle : {unknown.map((u) => `{${u}}`).join(', ')}</p>}
      </div>

      <div className="send-preview" aria-live="polite">
        <span className="send-preview-label">Aperçu</span>
        <p>{preview}</p>
      </div>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onTemplate(DEFAULT_TEMPLATE)} disabled={template === DEFAULT_TEMPLATE}>
        <i className="ti ti-arrow-back-up" aria-hidden="true" /> Rétablir le message par défaut
      </button>

      <div className="field" style={{ marginTop: 16 }}>
        <label htmlFor="send-code">Indicatif pays par défaut</label>
        <select id="send-code" value={code} onChange={(e) => onCode(e.target.value)}>
          {!COUNTRIES[code] && <option value={code}>+{code}</option>}
          {COUNTRY_LIST.map(([c, p]) => <option key={c} value={c}>{p.name} (+{c})</option>)}
        </select>
        <span className="send-set-sub">Utilisé pour les numéros écrits sans indicatif. Pour un autre pays, écris le numéro avec + et son indicatif.</span>
      </div>
    </section>
  );
}
