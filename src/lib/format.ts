export const CURRENCY_CODE = 'XOF';
export const CURRENCY_LABEL = 'FCFA';

export function formatCurrency(n: number): string {
  return `${Math.round(n).toLocaleString('fr-FR')} ${CURRENCY_LABEL}`;
}
