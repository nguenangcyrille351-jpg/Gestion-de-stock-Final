import type { Sale } from '@/lib/types';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

interface CompanyInfo {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxId: string | null;
}

const PAYMENT_METHODS: Record<string, string> = {
  cash: 'Espèces',
  card: 'Carte bancaire',
  transfer: 'Virement',
  check: 'Chèque',
};

function buildInvoiceHtml(sale: Sale, company?: CompanyInfo): string {
  const currency = (n: number) =>
    `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

  const companyName = escapeHtml(company?.name || 'StockPro');
  const companyLines = [
    company?.address,
    company?.phone,
    company?.email,
    company?.taxId,
  ].filter(Boolean).map((s) => escapeHtml(String(s)));
  const companyInfoHtml = companyLines.length
    ? `<div class="logo-sub">${companyLines.join(' &middot; ')}</div>`
    : '<div class="logo-sub">Gestion de stock & réparations</div>';

  const items = sale.sale_items || [];
  const customerName = escapeHtml(sale.customers?.name ?? 'Vente sans client');
  const customerPhone = escapeHtml(sale.customers?.phone ?? '');
  const customerAddress = escapeHtml(sale.customers?.address ?? '');
  const customerNeighborhood = escapeHtml(sale.customers?.neighborhood ?? '');
  const date = new Date(sale.created_at).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const rows = items
    .map(
      (item) => `
      <tr>
        <td>${escapeHtml(item.products?.name ?? '—')}<br><span style="font-size:11px;color:#94a3b8">${escapeHtml(item.products?.reference ?? '')}</span></td>
        <td style="text-align:center">${item.quantity}</td>
        <td style="text-align:right">${currency(item.unit_price)}</td>
        <td style="text-align:right">${currency(item.line_total)}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Facture ${sale.invoice_number}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 40px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 40px; }
  .logo { font-size: 24px; font-weight: 700; color: #2563eb; }
  .logo-sub { font-size: 12px; color: #64748b; margin-top: 2px; }
  .invoice-meta { text-align: right; }
  .invoice-title { font-size: 20px; font-weight: 600; }
  .invoice-number { font-size: 14px; color: #64748b; margin-top: 4px; }
  .section { margin-bottom: 30px; }
  .section-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin-bottom: 6px; }
  .section-value { font-size: 14px; font-weight: 500; }
  .info-grid { display: flex; gap: 40px; margin-bottom: 30px; }
  .customer-details { font-size: 13px; color: #475569; line-height: 1.6; margin-top: 5px; }
  .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 60px; margin-top: 70px; page-break-inside: avoid; }
  .signature-box { min-height: 110px; border-top: 1px solid #94a3b8; padding-top: 8px; font-size: 12px; color: #64748b; }
  .signature-image { display: block; max-width: 220px; max-height: 80px; margin-top: -85px; margin-bottom: 48px; object-fit: contain; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 30px; }
  thead tr { background: #f1f5f9; }
  th { padding: 10px 12px; font-size: 12px; font-weight: 600; color: #475569; text-transform: uppercase; letter-spacing: 0.03em; }
  td { padding: 12px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
  .totals { margin-left: auto; width: 300px; }
  .totals-row { display: flex; justify-content: space-between; padding: 6px 0; font-size: 14px; color: #475569; }
  .totals-row.bold { font-weight: 700; font-size: 16px; color: #1e293b; border-top: 2px solid #e2e8f0; margin-top: 8px; padding-top: 12px; }
  .footer { margin-top: 60px; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center; }
  @media print { body { padding: 20px; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo">${companyName}</div>
      ${companyInfoHtml}
    </div>
    <div class="invoice-meta">
      <div class="invoice-title">FACTURE</div>
      <div class="invoice-number">${escapeHtml(sale.invoice_number)}</div>
      <div style="font-size:13px;color:#64748b;margin-top:8px">${date}</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="section">
      <div class="section-label">Client</div>
      <div class="section-value">${customerName}</div>
      <div class="customer-details">${[customerPhone, customerNeighborhood, customerAddress].filter(Boolean).join('<br>')}</div>
    </div>
    <div class="section">
      <div class="section-label">Paiement</div>
      <div class="section-value">${sale.payment_method ? escapeHtml(PAYMENT_METHODS[sale.payment_method] ?? sale.payment_method) : '—'}</div>
    </div>
    <div class="section">
      <div class="section-label">Statut</div>
      <div class="section-value">${sale.status === 'completed' ? 'Finalisée' : sale.status === 'cancelled' ? 'Annulée' : 'En attente'}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="text-align:left">Produit</th>
        <th style="text-align:center">Qté</th>
        <th style="text-align:right">Prix unit.</th>
        <th style="text-align:right">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="totals">
    <div class="totals-row"><span>Sous-total</span><span>${currency(sale.subtotal)}</span></div>
    ${sale.discount > 0 ? `<div class="totals-row" style="color:#ef4444"><span>Remise</span><span>-${currency(sale.discount)}</span></div>` : ''}
    <div class="totals-row"><span>TVA (${sale.tax_rate}%)</span><span>${currency(sale.tax_amount)}</span></div>
    <div class="totals-row bold"><span>Total</span><span>${currency(sale.total)}</span></div>
  </div>

  <div class="signatures">
    <div class="signature-box">
      ${sale.customer_signature ? `<img class="signature-image" src="${escapeHtml(sale.customer_signature)}" alt="Signature du client">` : ''}
      Signature du client
    </div>
    <div class="signature-box">
      ${sale.seller_signature ? `<img class="signature-image" src="${escapeHtml(sale.seller_signature)}" alt="Signature du vendeur">` : ''}
      Signature du vendeur
    </div>
  </div>

  <div class="footer">
    Merci de votre confiance — ${companyName}
  </div>
</body>
</html>`;
}

export function printInvoice(sale: Sale, company?: CompanyInfo) {
  const html = buildInvoiceHtml(sale, company);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const contentWindow = iframe.contentWindow;
  const triggerPrint = () => {
    try {
      contentWindow?.focus();
      contentWindow?.print();
    } catch {
      /* ignore */
    }
    setTimeout(() => {
      if (iframe.parentNode) document.body.removeChild(iframe);
    }, 1000);
  };

  // Wait for images (signatures) to load before printing
  const imgs = Array.from(doc.images || []);
  const pending = imgs.filter((img) => !img.complete);
  if (pending.length === 0) {
    setTimeout(triggerPrint, 300);
  } else {
    let loaded = 0;
    const onDone = () => {
      loaded++;
      if (loaded >= pending.length) setTimeout(triggerPrint, 300);
    };
    pending.forEach((img) => {
      img.addEventListener('load', onDone);
      img.addEventListener('error', onDone);
    });
  }
}

export async function downloadInvoicePDF(sale: Sale, company?: CompanyInfo) {
  const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '800px';
  container.innerHTML = buildInvoiceHtml(sale, company);
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    if (imgHeight <= pageHeight) {
      pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
    } else {
      // Multi-page handling
      let remaining = canvas.height;
      let position = 0;
      const pageSliceHeight = (canvas.width * pageHeight) / pageWidth;
      while (remaining > 0) {
        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = Math.min(pageSliceHeight, remaining);
        const ctx = sliceCanvas.getContext('2d');
        if (!ctx) break;
        ctx.drawImage(
          canvas,
          0, position,
          canvas.width, sliceCanvas.height,
          0, 0,
          canvas.width, sliceCanvas.height
        );
        const sliceData = sliceCanvas.toDataURL('image/png');
        if (position > 0) pdf.addPage();
        pdf.addImage(sliceData, 'PNG', 0, 0, imgWidth, (sliceCanvas.height * imgWidth) / canvas.width);
        remaining -= sliceCanvas.height;
        position += sliceCanvas.height;
      }
    }

    pdf.save(`Facture_${sale.invoice_number}.pdf`);
  } finally {
    if (container.parentNode) document.body.removeChild(container);
  }
}

interface ReportExportData {
  periodLabel: string;
  totalRevenue: number;
  totalProfit: number;
  totalSales: number;
  avgSaleValue: number;
  totalRepairs: number;
  repairsRevenue: number;
  stockValue: number;
  stockUnits: number;
  totalProducts: number;
  totalCustomers: number;
  lowStockCount: number;
  outOfStockCount: number;
  topProducts: Array<{ name: string; reference: string; quantity_sold: number; revenue: number }>;
  topCustomers: Array<{ name: string; purchases: number; total_spent: number }>;
}

export function printReport(data: ReportExportData, company?: CompanyInfo) {
  const win = window.open('', '_blank', 'width=800,height=600');
  if (!win) return;

  const companyName = company?.name || 'StockPro';
  const currency = (n: number) =>
    `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

  const productRows = data.topProducts
    .map(
      (p, i) =>
        `<tr><td style="text-align:center">${i + 1}</td><td>${escapeHtml(p.name)}<br><span style="font-size:11px;color:#94a3b8">${escapeHtml(p.reference)}</span></td><td style="text-align:center">${p.quantity_sold}</td><td style="text-align:right">${currency(p.revenue)}</td></tr>`
    )
    .join('');

  const customerRows = data.topCustomers
    .map(
      (c, i) =>
        `<tr><td style="text-align:center">${i + 1}</td><td>${escapeHtml(c.name)}</td><td style="text-align:center">${c.purchases}</td><td style="text-align:right">${currency(c.total_spent)}</td></tr>`
    )
    .join('');

  const kpis = [
    { label: "Chiffre d'affaires", value: currency(data.totalRevenue) },
    { label: 'Bénéfice', value: currency(data.totalProfit) },
    { label: 'Nombre de ventes', value: String(data.totalSales) },
    { label: 'Vente moyenne', value: currency(data.avgSaleValue) },
    { label: 'Réparations', value: `${data.totalRepairs} (${currency(data.repairsRevenue)})` },
    { label: 'Valeur du stock', value: currency(data.stockValue) },
    { label: 'Unités en stock', value: String(data.stockUnits) },
    { label: 'Produits', value: String(data.totalProducts) },
    { label: 'Clients', value: String(data.totalCustomers) },
    { label: 'Alertes stock', value: `${data.outOfStockCount} épuisé(s), ${data.lowStockCount} faible(s)` },
  ];

  const kpiGrid = kpis
    .map(
      (k) =>
        `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:12px"><div style="font-size:11px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.03em">${k.label}</div><div style="font-size:16px;font-weight:700;margin-top:4px">${k.value}</div></div>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Rapport StockPro</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 40px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px; }
  .logo { font-size: 24px; font-weight: 700; color: #2563eb; }
  .logo-sub { font-size: 12px; color: #64748b; margin-top: 2px; }
  .report-meta { text-align: right; }
  .report-title { font-size: 20px; font-weight: 600; }
  .report-period { font-size: 14px; color: #64748b; margin-top: 4px; }
  .section-title { font-size: 14px; font-weight: 600; margin: 30px 0 12px; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0; }
  .kpi-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; }
  table { width: 100%; border-collapse: collapse; }
  thead tr { background: #f1f5f9; }
  th { padding: 10px 12px; font-size: 12px; font-weight: 600; color: #475569; text-transform: uppercase; }
  td { padding: 10px 12px; font-size: 13px; border-bottom: 1px solid #e2e8f0; }
  .footer { margin-top: 50px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; text-align: center; }
  @media print { body { padding: 20px; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo">${companyName}</div>
      <div class="logo-sub">Rapport de performance</div>
    </div>
    <div class="report-meta">
      <div class="report-title">RAPPORT</div>
      <div class="report-period">${escapeHtml(data.periodLabel)}</div>
      <div style="font-size:12px;color:#94a3b8;margin-top:4px">Généré le ${new Date().toLocaleString('fr-FR')}</div>
    </div>
  </div>

  <div class="section-title">Indicateurs clés</div>
  <div class="kpi-grid">${kpiGrid}</div>

  <div class="section-title">Top produits vendus</div>
  <table>
    <thead><tr><th style="text-align:center">#</th><th style="text-align:left">Produit</th><th style="text-align:center">Qté vendue</th><th style="text-align:right">Chiffre d'affaires</th></tr></thead>
    <tbody>${productRows || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px">Aucune donnée</td></tr>'}</tbody>
  </table>

  <div class="section-title">Top clients</div>
  <table>
    <thead><tr><th style="text-align:center">#</th><th style="text-align:left">Client</th><th style="text-align:center">Achats</th><th style="text-align:right">Total dépensé</th></tr></thead>
    <tbody>${customerRows || '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:20px">Aucune donnée</td></tr>'}</tbody>
  </table>

  <div class="footer">
    Rapport généré par ${companyName} — ${new Date().toLocaleDateString('fr-FR')}
  </div>

  <script>
    window.onload = function() { window.print(); }
  </script>
</body>
</html>`;

  win.document.write(html);
  win.document.close();
}
