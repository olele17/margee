/**
 * Document public (/d/:token) : lien, titre, et conversion de la réponse
 * de get_public_document vers le format attendu par les PDF (les mêmes
 * que ceux de l'e-commerçant, sans le téléphone ni l'adresse du client).
 */
export const TYPE_LABELS = { receipt: 'Reçu', quote: 'Devis', invoice: 'Facture' };

export const publicLink = (token) => `${window.location.origin}/d/${token}`;

export const documentTitle = (d) => `${TYPE_LABELS[d.type]} n° ${d.number} — ${d.shop.name}`;

function toAccount(shop) {
  return {
    businessName: shop.name || '',
    phone: shop.phone || '',
    email: '', // jamais l'email de connexion
    subscription: { plan: shop.margee_mention ? 'free' : 'pro' },
    receiptSettings: {
      logo: shop.logo || null,
      address: shop.address || '',
      city: shop.city || '',
      note: shop.note || '',
      email: shop.email || '',
      signatureImage: shop.signature || null,
      colorPrimary: shop.color_primary || null,
      colorAccent: shop.color_accent || null,
    },
  };
}

/** Télécharge le PDF. Le générateur n'est chargé qu'au clic (page légère). */
export async function downloadPublicPdf(d) {
  const account = toAccount(d.shop);
  if (d.type === 'receipt') {
    const { downloadReceiptPdf } = await import('./receiptPdf');
    const it = d.items[0];
    downloadReceiptPdf(account, {
      receiptNumber: d.number, date: d.date, clientName: d.client_name || '', clientPhone: '', clientAddress: '',
      productName: it.description, qty: Number(it.qty), price: Number(it.unit_price),
      deliveryCost: Number(d.delivery) || 0, deliveryPaidByClient: true,
    });
    return;
  }
  const { downloadDocumentPdf } = await import('./documentPdf');
  downloadDocumentPdf(account, {
    kind: d.type, number: d.number, status: d.status || '', paidAt: d.paid_at,
    clientName: d.client_name || '', clientPhone: '', clientEmail: '', clientAddress: '',
    issueDate: d.date, dueDate: d.due_date || '',
    items: d.items.map((it) => ({ description: it.description, qty: Number(it.qty), unitPrice: Number(it.unit_price), total: Number(it.total) })),
    discountPercent: Number(d.discount_percent) || 0, taxRate: Number(d.tax_rate) || 0,
    subtotal: Number(d.subtotal), discountAmount: Number(d.discount_amount), taxAmount: Number(d.tax_amount),
    total: Number(d.total), notes: d.notes || '',
  });
}
