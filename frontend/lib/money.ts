/**
 * Formats a monetary amount as a localized currency string.
 * Use this ONLY in non-JSX contexts (template literals, state messages).
 * For rendering in JSX, always use <MoneyDisplay /> instead.
 */
export function formatMoney(
  amount: number | string | null | undefined,
  currency = 'CLP',
  options?: Intl.NumberFormatOptions
): string {
  const n = Number(amount)
  if (isNaN(n) || amount === null || amount === undefined) return '—'
  const formatter = new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
    ...options,
  })
  // es-CL pone el signo después del símbolo (`$-4.590`); en todo el sistema va delante (`-$4.590`).
  const body = formatter.format(Math.abs(n))
  return n < 0 && Number(formatter.format(Math.abs(n)).replace(/[^\d]/g, '')) !== 0 ? `-${body}` : body
}

export const formatCurrency = formatMoney;

/**
 * Formats a numeric quantity with locale-aware thousand separators.
 * Use this ONLY in non-JSX contexts (template literals, state messages, tooltips).
 * For rendering in JSX, always use <QuantityDisplay /> instead.
 */
export function formatQuantity(
  value: number | string | null | undefined,
  decimals = 0,
): string {
  const n = Number(value)
  if (isNaN(n) || value === null || value === undefined) return '—'
  return new Intl.NumberFormat('es-CL', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n)
}

/**
 * Axis-sized money (`$800 M`, `$1,2 MM`, `$45 mil`): full amounts (`$800.000.000`) overlap on a chart axis.
 * M = millones, MM = miles de millones. Tooltips and tables keep the exact `formatMoney`.
 */
export function formatCompactMoney(
  amount: number | string | null | undefined,
  currency = 'CLP',
): string {
  const n = Number(amount)
  if (isNaN(n) || amount === null || amount === undefined) return '—'
  const abs = Math.abs(n)
  const symbol = formatMoney(0, currency).replace(/[\d\s.,]/g, '')
  const sign = n < 0 ? '-' : ''
  const short = (value: number, unit: string) => {
    const text = formatQuantity(value, value < 10 && !Number.isInteger(value) ? 1 : 0)
    return `${sign}${symbol}${text} ${unit}`
  }
  if (abs >= 1e9) return short(abs / 1e9, 'MM')
  if (abs >= 1e6) return short(abs / 1e6, 'M')
  if (abs >= 1e4) return short(abs / 1e3, 'mil')
  return formatMoney(n, currency)
}

/**
 * Percentage with a decimal comma (`36,0%`). `value` is already a percentage (36 → `36,0%`).
 * Use this instead of `toFixed(n) + '%'`, which prints a decimal point.
 */
export function formatPercent(
  value: number | string | null | undefined,
  decimals = 1,
): string {
  const n = Number(value)
  if (isNaN(n) || value === null || value === undefined) return '—'
  return `${formatQuantity(n, decimals)}%`
}
