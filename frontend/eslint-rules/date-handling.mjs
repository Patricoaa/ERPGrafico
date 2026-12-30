/**
 * Date handling guards — GOVERNANCE.md rule 47, component-entity-view.md (kind `date`).
 *
 *   - no-date-only-ctor: `new Date("YYYY-MM-DD")` parses as UTC midnight and shifts the day in
 *     negative offsets (Chile UTC-3/-4). Date-only values go through `parseDateOnly`
 *     (`@/lib/utils`) or `new Date(y, m - 1, d)`. Flags: a date-only string literal, a template
 *     literal that starts like one, and a single identifier/member argument whose name reads as a
 *     date-only field (`date`, `dueDate`, `issue_date`, `from`/`to` ranges…). Datetime names
 *     (`createdAt`, `*_at`, `timestamp`, `datetime`) are not flagged.
 *   - no-adhoc-date-format: `toLocaleDateString` / `toLocaleTimeString` / `Intl.DateTimeFormat`
 *     outside the shared formatters. Use the `date` value kind, `formatDate`/`formatPlainDate`.
 *
 *   - no-device-day (ADR-0272): the day of an instant depends on the timezone. Flags cutting it out of
 *     the text (`x.toISOString().split("T")`, `date.split("T")`) and taking "today" from the device
 *     (`new Date().getFullYear()`, `toDateOnlyISO(new Date())`, `format(new Date(), …)`,
 *     `serverDate ?? new Date()`). Use `businessDayOf`, `businessToday` or `businessTodayDate`
 *     (`@/lib/business-date`), and `toDateOnlyISO` for a calendar `Date`.
 *
 * Test and story files are skipped; `lib/business-date.ts`, `lib/utils.ts` and the entity-view formatters own the logic.
 */

const OWNERS = /(?:^|\/)(?:lib\/utils\.ts|lib\/business-date\.ts|components\/entity-view\/core\/formatters\.ts)$/
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const DATE_ONLY_PREFIX = /^\d{4}-\d{2}-\d{2}/
const DATE_NAME = /(?:^|[_.])(?:date|due|from|to)$|(?:Date|Due|From|To)$|^(?:date|due|from|to)$/
const DATETIME_NAME = /(?:_at|At|time|Time|timestamp|Timestamp|now|Now)$|^history_date$|^buildDate$/

function skip(filename) {
  return (
    OWNERS.test(filename.replaceAll('\\', '/')) ||
    /\.(test|spec|stories)\.[tj]sx?$/.test(filename) ||
    /(?:^|\/)components\/ui\//.test(filename.replaceAll('\\', '/')) ||
    filename.includes('__tests__')
  )
}

function argName(arg) {
  if (arg.type === 'Identifier') return arg.name
  if (arg.type === 'MemberExpression' && !arg.computed && arg.property.type === 'Identifier') return arg.property.name
  return null
}

const noDateOnlyCtor = {
  meta: {
    type: 'problem',
    docs: { description: 'Date-only strings must not be parsed with new Date(string) (UTC shift).' },
    schema: [],
    messages: {
      shift:
        'new Date(<date-only string>) parses as UTC and can shift the day. Use parseDateOnly() from @/lib/utils or new Date(y, m - 1, d).',
    },
  },
  create(context) {
    if (skip(context.filename)) return {}
    return {
      NewExpression(node) {
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'Date' || node.arguments.length !== 1) return
        const arg = node.arguments[0]
        let bad = false
        if (arg.type === 'Literal' && typeof arg.value === 'string') bad = DATE_ONLY.test(arg.value)
        else if (arg.type === 'TemplateLiteral') bad = DATE_ONLY_PREFIX.test(arg.quasis[0]?.value.cooked ?? '') && !arg.quasis.some((q) => q.value.cooked.includes('T'))
        else {
          const name = argName(arg)
          bad = name !== null && DATE_NAME.test(name) && !DATETIME_NAME.test(name)
        }
        if (bad) context.report({ node, messageId: 'shift' })
      },
    }
  },
}

const noAdhocDateFormat = {
  meta: {
    type: 'suggestion',
    docs: { description: 'Format dates through the shared formatters / date value kind.' },
    schema: [],
    messages: {
      format:
        'Do not format dates with {{ what }}. Use the `date` value kind, formatDate() (@/components/entity-view) or formatPlainDate() (@/lib/utils).',
    },
  },
  create(context) {
    if (skip(context.filename)) return {}
    return {
      "CallExpression[callee.property.name=/^toLocale(Date|Time)String$/]"(node) {
        context.report({ node, messageId: 'format', data: { what: `.${node.callee.property.name}()` } })
      },
      "MemberExpression[object.name='Intl'][property.name='DateTimeFormat']"(node) {
        // `Intl.DateTimeFormat().resolvedOptions()` only reads the browser timezone.
        const call = node.parent
        if (call?.type === 'CallExpression' && call.parent?.type === 'MemberExpression' && call.parent.property.name === 'resolvedOptions') return
        context.report({ node, messageId: 'format', data: { what: 'Intl.DateTimeFormat' } })
      },
    }
  },
}

const DEVICE_DAY_GETTER = /^get(?:FullYear|Month|Date|Day)$|^toDateString$/
const CALENDAR_HELPER = /^(?:toDateOnlyISO|format|(?:start|end)Of(?:Day|Week|Month|Quarter|Year)|(?:add|sub)(?:Days|Weeks|Months|Years))$/
const CUT = new Set(['split', 'slice', 'substring'])

const isDeviceNow = (node) => node?.type === 'NewExpression' && node.callee.name === 'Date' && node.arguments.length === 0
const calledMethod = (node) => (node?.type === 'CallExpression' && node.callee.type === 'MemberExpression' ? node.callee.property.name : undefined)

const noDeviceDay = {
  meta: {
    type: 'problem',
    docs: { description: 'The day of an instant is taken in the business timezone, never from its text or the device.' },
    schema: [],
    messages: {
      cut: 'Cutting the text gives the UTC day (tomorrow, at night in Chile). Use toDateOnlyISO() for a calendar Date or businessDayOf() for an instant.',
      device: 'This is the day of the device, not of the business. Use businessToday() or businessTodayDate() from @/lib/business-date.',
    },
  },
  create(context) {
    if (skip(context.filename)) return {}
    return {
      CallExpression(node) {
        const method = calledMethod(node)
        if (CUT.has(method)) {
          const splitsT = method === 'split' && node.arguments[0]?.value === 'T'
          if (splitsT || calledMethod(node.callee.object) === 'toISOString') context.report({ node, messageId: 'cut' })
        }
        if (DEVICE_DAY_GETTER.test(method ?? '') && isDeviceNow(node.callee.object)) context.report({ node, messageId: 'device' })
        if (node.callee.type === 'Identifier' && CALENDAR_HELPER.test(node.callee.name) && isDeviceNow(node.arguments[0])) {
          context.report({ node, messageId: 'device' })
        }
      },
      LogicalExpression(node) {
        if (isDeviceNow(node.right) && /date$/i.test(argName(node.left) ?? '')) context.report({ node, messageId: 'device' })
      },
    }
  },
}

const dateHandling = { rules: { 'no-date-only-ctor': noDateOnlyCtor, 'no-adhoc-date-format': noAdhocDateFormat, 'no-device-day': noDeviceDay } };

export default dateHandling;
