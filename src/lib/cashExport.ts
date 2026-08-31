import type { CashTransaction } from '@/lib/types';
import { PAYMENT_METHOD_LABELS, REFERENCE_TYPE_LABELS } from '@/lib/types';

export interface CompanyInfo {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  taxId: string | null;
  logo_url?: string | null;
}

export interface CashReportData {
  periodLabel: string;
  startDate: string;
  endDate: string;
  transactions: CashTransaction[];
  totalIn: number;
  totalOut: number;
  balance: number;
  count: number;
  generatedBy: string;
}

const currency = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

function escapeHtml(str: string): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtDateTime(iso: string): string {
  return `${fmtDate(iso)} ${fmtTime(iso)}`;
}

function refLabel(t: CashTransaction): string {
  if (t.reference_type && REFERENCE_TYPE_LABELS[t.reference_type]) {
    return REFERENCE_TYPE_LABELS[t.reference_type];
  }
  return t.reference_type ? t.reference_type : '—';
}

function paymentLabel(t: CashTransaction): string {
  if (!t.payment_method) return '—';
  return PAYMENT_METHOD_LABELS[t.payment_method] ?? t.payment_method;
}

function userLabel(t: CashTransaction): string {
  if (t.profiles?.full_name) return t.profiles.full_name;
  if (t.profiles?.email) return t.profiles.email;
  return '—';
}

function fileSafeDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function reportFileName(data: CashReportData, ext: string): string {
  const s = fileSafeDate(new Date(data.startDate));
  const e = fileSafeDate(new Date(data.endDate));
  return `Rapport_Caisse_${s}_${e}.${ext}`;
}

// =========================================================
// Shared HTML builder for PDF + Print
// =========================================================

function buildReportHtml(data: CashReportData, company?: CompanyInfo): string {
  const companyName = escapeHtml(company?.name || 'StockPro');
  const companyLines = [
    company?.address,
    company?.phone,
    company?.email,
    company?.taxId,
  ].filter(Boolean).map((s) => escapeHtml(String(s)));
  const companyInfoHtml = companyLines.length
    ? `<div class="logo-sub">${companyLines.join(' &middot; ')}</div>`
    : '<div class="logo-sub">Gestion de stock &amp; réparations</div>';

  const logoHtml = company?.logo_url
    ? `<img src="${escapeHtml(company.logo_url)}" alt="logo" class="logo-img">`
    : '';

  const rows = data.transactions
    .map(
      (t) => `
      <tr>
        <td>${fmtDate(t.created_at)}</td>
        <td>${fmtTime(t.created_at)}</td>
        <td>${escapeHtml(t.reference_number ?? '—')}</td>
        <td>${escapeHtml(refLabel(t))}</td>
        <td>${escapeHtml(userLabel(t))}</td>
        <td>${escapeHtml(t.customer_name ?? '—')}</td>
        <td>${escapeHtml(paymentLabel(t))}</td>
        <td class="num ${t.type === 'in' ? 'in' : 'out'}">${t.type === 'in' ? '+' : '−'} ${currency(t.amount)}</td>
      </tr>`
    )
    .join('');

  const kpis = [
    { label: 'Entrées totales', value: currency(data.totalIn), cls: 'in' },
    { label: 'Sorties totales', value: currency(data.totalOut), cls: 'out' },
    { label: 'Solde net', value: currency(data.balance), cls: data.balance >= 0 ? '' : 'out' },
    { label: 'Nombre d\'opérations', value: String(data.count), cls: '' },
  ];

  const kpiGrid = kpis
    .map(
      (k) =>
        `<div class="kpi"><div class="kpi-label">${k.label}</div><div class="kpi-value ${k.cls}">${k.value}</div></div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>Rapport de caisse</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; padding: 40px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 30px; }
  .logo-wrap { display: flex; align-items: center; gap: 12px; }
  .logo-img { width: 48px; height: 48px; object-fit: contain; border-radius: 8px; }
  .logo { font-size: 22px; font-weight: 700; color: #2563eb; }
  .logo-sub { font-size: 12px; color: #64748b; margin-top: 2px; }
  .report-meta { text-align: right; }
  .report-title { font-size: 20px; font-weight: 600; }
  .report-period { font-size: 14px; color: #64748b; margin-top: 4px; }
  .report-gen { font-size: 12px; color: #94a3b8; margin-top: 4px; }
  .section-title { font-size: 14px; font-weight: 600; margin: 24px 0 12px; padding-bottom: 8px; border-bottom: 2px solid #e2e8f0; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 24px; }
  .kpi { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
  .kpi-label { font-size: 11px; text-transform: uppercase; color: #94a3b8; letter-spacing: 0.03em; }
  .kpi-value { font-size: 16px; font-weight: 700; margin-top: 4px; }
  .kpi-value.in { color: #059669; }
  .kpi-value.out { color: #dc2626; }
  table { width: 100%; border-collapse: collapse; }
  thead tr { background: #f1f5f9; }
  th { padding: 8px 10px; font-size: 11px; font-weight: 600; color: #475569; text-transform: uppercase; letter-spacing: 0.03em; text-align: left; }
  td { padding: 8px 10px; font-size: 12px; border-bottom: 1px solid #e2e8f0; }
  td.num { text-align: right; font-weight: 600; white-space: nowrap; }
  td.in { color: #059669; }
  td.out { color: #dc2626; }
  .footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; }
  @media print {
    body { padding: 20px; }
    .kpi-grid { grid-template-columns: repeat(4, 1fr); }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
  }
</style>
</head>
<body>
  <div class="header">
    <div class="logo-wrap">
      ${logoHtml}
      <div>
        <div class="logo">${companyName}</div>
        ${companyInfoHtml}
      </div>
    </div>
    <div class="report-meta">
      <div class="report-title">RAPPORT DE CAISSE</div>
      <div class="report-period">${escapeHtml(data.periodLabel)}</div>
      <div class="report-gen">Généré le ${new Date().toLocaleString('fr-FR')}</div>
    </div>
  </div>

  <div class="section-title">Résumé de la période</div>
  <div class="kpi-grid">${kpiGrid}</div>

  <div class="section-title">Détail des opérations</div>
  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Heure</th>
        <th>Référence</th>
        <th>Type</th>
        <th>Utilisateur</th>
        <th>Client</th>
        <th>Paiement</th>
        <th style="text-align:right">Montant</th>
      </tr>
    </thead>
    <tbody>
      ${rows || `<tr><td colspan="8" style="text-align:center;color:#94a3b8;padding:20px">Aucune opération sur cette période</td></tr>`}
    </tbody>
  </table>

  <div class="footer">
    <span>Généré par ${escapeHtml(data.generatedBy)} — ${new Date().toLocaleDateString('fr-FR')}</span>
    <span>${companyName}</span>
  </div>
</body>
</html>`;
}

// =========================================================
// Print
// =========================================================

export function printCashReport(data: CashReportData, company?: CompanyInfo) {
  const win = window.open('', '_blank', 'width=900,height=650');
  if (!win) return;
  win.document.write(buildReportHtml(data, company));
  win.document.close();
  win.onload = () => {
    win.focus();
    win.print();
  };
}

// =========================================================
// PDF (jsPDF + html2canvas, multi-page)
// =========================================================

export async function downloadCashReportPDF(data: CashReportData, company?: CompanyInfo) {
  const [{ default: jsPDF }, { default: html2canvas }] = await Promise.all([
    import('jspdf'),
    import('html2canvas'),
  ]);

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '900px';
  container.innerHTML = buildReportHtml(data, company);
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

    pdf.save(reportFileName(data, 'pdf'));
  } finally {
    if (container.parentNode) document.body.removeChild(container);
  }
}

// =========================================================
// CSV
// =========================================================

function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? '' : String(value);
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadCashReportCSV(data: CashReportData) {
  const header = [
    'Date',
    'Heure',
    'Référence',
    'Type',
    'Description',
    'Catégorie',
    'Utilisateur',
    'Client',
    'Mode de paiement',
    'Montant',
    'Sens',
  ];
  const lines = [header.map(csvCell).join(',')];
  for (const t of data.transactions) {
    lines.push(
      [
        fmtDate(t.created_at),
        fmtTime(t.created_at),
        t.reference_number ?? '',
        refLabel(t),
        t.description,
        t.category ?? '',
        userLabel(t),
        t.customer_name ?? '',
        paymentLabel(t),
        t.amount,
        t.type === 'in' ? 'Entrée' : 'Sortie',
      ]
        .map(csvCell)
        .join(',')
    );
  }
  lines.push('');
  lines.push(`Entrées,${data.totalIn}`);
  lines.push(`Sorties,${data.totalOut}`);
  lines.push(`Solde net,${data.balance}`);
  lines.push(`Nombre d'opérations,${data.count}`);

  const csv = '\uFEFF' + lines.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, reportFileName(data, 'csv'));
}

// =========================================================
// Excel (.xlsx via SpreadsheetML XML — no extra dependency)
// =========================================================

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function downloadCashReportExcel(data: CashReportData) {
  const headerCells = [
    'Date', 'Heure', 'Référence', 'Type', 'Description', 'Catégorie',
    'Utilisateur', 'Client', 'Mode de paiement', 'Montant', 'Sens',
  ]
    .map((h) => `<Cell><Data ss:Type="String">${xmlEscape(h)}</Data></Cell>`)
    .join('');

  const rowsXml = data.transactions
    .map((t) => {
      const cells = [
        { v: fmtDate(t.created_at), type: 'String' },
        { v: fmtTime(t.created_at), type: 'String' },
        { v: t.reference_number ?? '', type: 'String' },
        { v: refLabel(t), type: 'String' },
        { v: t.description, type: 'String' },
        { v: t.category ?? '', type: 'String' },
        { v: userLabel(t), type: 'String' },
        { v: t.customer_name ?? '', type: 'String' },
        { v: paymentLabel(t), type: 'String' },
        { v: t.amount, type: 'Number' },
        { v: t.type === 'in' ? 'Entrée' : 'Sortie', type: 'String' },
      ]
        .map(
          (c) =>
            `<Cell><Data ss:Type="${c.type}">${xmlEscape(String(c.v))}</Data></Cell>`
        )
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const summaryRows = [
    { label: 'Entrées', value: data.totalIn },
    { label: 'Sorties', value: data.totalOut },
    { label: 'Solde net', value: data.balance },
    { label: "Nombre d'opérations", value: data.count },
  ]
    .map(
      (s) =>
        `<Row><Cell><Data ss:Type="String">${xmlEscape(s.label)}</Data></Cell><Cell><Data ss:Type="Number">${s.value}</Data></Cell></Row>`
    )
    .join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="Rapport Caisse">
  <Table>
   <Row>${headerCells}</Row>
   ${rowsXml}
   <Row></Row>
   ${summaryRows}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  triggerDownload(blob, reportFileName(data, 'xls'));
}

// =========================================================
// Helpers
// =========================================================

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
