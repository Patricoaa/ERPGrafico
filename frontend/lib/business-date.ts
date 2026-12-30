/**
 * Fechas de negocio (ADR-0272). Hay dos tipos y no se mezclan:
 *
 *   - Fecha civil: el día de un documento o un vencimiento. Texto `YYYY-MM-DD`, sin zona horaria.
 *     Como `Date` se representa con la medianoche local (`parseDateOnly` / `toDateOnlyISO`).
 *   - Instante: cuándo ocurrió algo. Texto ISO con desfase (`Z`, `-03:00`). Su día depende de la zona
 *     horaria, así que nunca se obtiene cortando el texto: se usa `businessDayOf`.
 */
export const BUSINESS_TIME_ZONE = 'America/Santiago'

const INSTANT = /T.*(?:Z|[+-]\d{2}:?\d{2})$/i
const DAY_MS = 86_400_000
/** Diferencias menores son latencia de red, no un reloj mal puesto. */
const CLOCK_TOLERANCE_MS = 60_000

// `en-CA` da `YYYY-MM-DD`.
const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const CLOCK_FORMAT = new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TIME_ZONE, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })

let clockOffsetMs = 0

/** Ajusta el «ahora» al reloj del servidor. Lo llama `useServerDate` con cada respuesta. */
export function syncServerClock(serverDatetime: string): void {
  const offset = new Date(serverDatetime).getTime() - Date.now()
  if (Number.isNaN(offset)) return
  clockOffsetMs = Math.abs(offset) > CLOCK_TOLERANCE_MS ? offset : 0
}

/** Instante actual según el servidor, aunque el equipo tenga mal la hora. */
export function businessNow(): Date {
  return new Date(Date.now() + clockOffsetMs)
}

/** `true` si el texto es un instante: fecha y hora con desfase explícito. */
export function isInstant(value: string): boolean {
  return INSTANT.test(value)
}

/** Día `YYYY-MM-DD` en Chile de un instante. Una fecha civil se devuelve igual. */
export function businessDayOf(value: string | Date): string {
  if (typeof value === 'string' && !isInstant(value)) return value.slice(0, 10)
  const date = typeof value === 'string' ? new Date(value) : value
  return Number.isNaN(date.getTime()) ? '' : DAY_FORMAT.format(date)
}

/** Hoy en Chile, `YYYY-MM-DD`. */
export function businessToday(): string {
  return businessDayOf(businessNow())
}

/** Hoy en Chile como `Date` a medianoche local, para calendarios y `date-fns`. */
export function businessTodayDate(): Date {
  const [year, month, day] = businessToday().split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** Milisegundos hasta que cambie el día en Chile. El día del cambio de hora puede adelantarse una hora. */
export function msUntilNextBusinessDay(): number {
  const [hours, minutes, seconds] = CLOCK_FORMAT.format(businessNow()).split(':').map(Number)
  return DAY_MS - (hours * 3600 + minutes * 60 + seconds) * 1000
}
