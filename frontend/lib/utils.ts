import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

/** Height roles of the density dial (ADR-0142 D4): `h-control-*` / `size-control-*` utilities in globals.css. */
const CONTROL_ROLES = ["xs", "sm", "md", "lg", "touch"].map((role) => `control-${role}`)

/** tailwind-merge that knows the control-height utilities, so `className="h-8"` still overrides `h-control-lg` (and vice versa). */
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      h: [{ h: CONTROL_ROLES }],
      size: [{ size: CONTROL_ROLES }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Single missing-value marker for tables, cards and money (ADR-0087 R2): an em dash, shown in secondary tone. */
export const EMPTY_VALUE = "—"

/** Flex + text alignment classes for cell content (DataCell `align`, entity-view kinds). */
export const FLEX_ALIGN_CLASS: Record<"start" | "center" | "end", string> = {
  start: "justify-start text-left",
  center: "justify-center text-center",
  end: "justify-end text-right",
}

/** Missing value: `null`, `undefined`, `""` or an empty array. `0` and `false` are values. */
export function isMissing(value: unknown): value is null | undefined | "" | readonly [] {
  return value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)
}

import { STATUS_MAP } from './badge-resolvers'

export function translateStatus(status: string | null | undefined): string {
  if (!status) return ''
  const upper = status.toUpperCase();

  if (STATUS_MAP[upper]) {
    return STATUS_MAP[upper].label;
  }

  const fallbackMap: Record<string, string> = {
    'PARTIAL_RECEIVED': 'Recibido Parcial',
    'CANCEL': 'Cancelado',
    'ACTIVE': 'Activo',
    'PAUSED': 'Pausado',
    'FINISHED': 'Terminada',
    'REJECTED': 'Rechazado',
    'VOID': 'Anulado',
    // Production Stages (some might be used as status)
    'MATERIAL_ASSIGNMENT': 'Asignación de Materiales',
    'MATERIAL_APPROVAL': 'Aprobación de Stock',
    'PREPRESS': 'Pre-Impresión',
    'PRESS': 'Impresión',
    'POSTPRESS': 'Post-Impresión',
    'RECTIFICATION': 'Rectificación',
    'SUBSCRIPTION_IN_PROGRESS': 'Suscripción en Proceso',
  }
  return fallbackMap[upper] || status
}

export function translateProductionStage(stage: string): string {
  if (!stage) return ''
  const translated = translateStatus(stage)
  return translated !== stage ? translated : stage.toLowerCase().replace(/_/g, ' ')
}

export function translateSalesChannel(channel: string): string {
  if (!channel) return ''
  const map: Record<string, string> = {
    'POS': 'Punto de Venta',
    'MANUAL': 'Manual',
    'E-COMMERCE': 'E-Commerce',
    'STORE_PICKUP': 'Retiro en Tienda',
  }
  return map[channel.toUpperCase()] || channel
}

export function translateReceivingStatus(status: string): string {
  return translateStatus(status)
}

export function translateFieldName(field: string): string {
  if (!field) return '';
  const lowerField = field.toLowerCase();

  const exactMap: Record<string, string> = {
    'customer_name': 'Nombre Cliente',
    'supplier_name': 'Nombre Proveedor',
    'status': 'Estado',
    'price': 'Precio',
    'quantity': 'Cantidad',
    'date': 'Fecha',
    'description': 'Descripción',
    'notes': 'Notas',
    'total': 'Total',
    'payment_method': 'Método de Pago',
    'delivery_date': 'Fecha de Entrega',
    'warehouse': 'Bodega',
    'warehouse_name': 'Almacén',
    'product': 'Producto',
    'uom': 'U. Medida',
    'unit_price': 'Precio Unit.',
    'price_unit': 'Precio Unit.',
    'qty': 'Cantidad',
    'subtotal': 'Subtotal',
    'tax_amount': 'IVA',
    'taxes': 'Impuestos',
    'total_amount': 'Monto Total',
    'payment_method_name': 'Método de Pago',
    'comment': 'Comentario',
    'is_active': 'Activo',
    'internal_reference': 'Ref. Interna',
    'barcode': 'Código de Barras',
    'category': 'Categoría',
    'cost': 'Costo',
    'weight': 'Peso',
    'volume': 'Volumen',
    'email': 'Email',
    'phone': 'Teléfono',
    'address': 'Dirección',
    'city': 'Ciudad',
    'country': 'País',
    'tax_id': 'RUT',
    'rut': 'RUT',
    'user': 'Usuario',
    'role': 'Rol',
    'company': 'Empresa',
    'permissions': 'Permisos',
    'type': 'Tipo',
    'code': 'Código',
    'amount': 'Monto',
    'currency': 'Moneda',
    'is_default_customer': 'Es Cliente por Defecto',
    'contact_name': 'Nombre Contacto',
    'document_type': 'Tipo Documento',
    'document_number': 'Nº Documento',
    'issue_date': 'Fecha Emisión',
    'due_date': 'Fecha Vencimiento',
    'payment_term': 'Plazo de Pago',
    'sales_channel': 'Canal de Venta',
    'stage': 'Etapa',
    'priority': 'Prioridad',
    'discount': 'Descuento',
    'net_amount': 'Monto Neto',
    'base_amount': 'Monto Base',
    'balance': 'Saldo',
    'account': 'Cuenta',
    'bank': 'Banco',
    'journal': 'Diario',
    'invoice_status': 'Estado Factura',
    'delivery_status': 'Estado Entrega',
    'receipt_status': 'Estado Recepción',
    'location': 'Ubicación',
    'source_document': 'Documento Origen',
    'credit_last_valuated': 'Ult. Evaluación de Crédito',
    'can_be_sold': 'Habilitado para Venta',
    'can_be_purchased': 'Habilitado para Compra',
    'has_bom': 'Tiene Lista de Materiales',
    'requires_advanced_manufacturing': 'Requiere Fabricación Avanzada',
    'mfg_auto_finalize': 'Permite entrega inmediata',
    'mfg_enable_prepress': 'Fáb.: Hab. Pre-Impresión',
    'mfg_enable_press': 'Fáb.: Hab. Impresión',
    'mfg_enable_postpress': 'Fáb.: Hab. Post-Impresión',
    'mfg_prepress_design': 'Fáb. Pre: Diseño',
    'mfg_prepress_specs': 'Fáb. Pre: Especificaciones',
    'mfg_prepress_folio': 'Fáb. Pre: Folios',
    'mfg_press_offset': 'Fáb. Imp: Offset',
    'mfg_press_digital': 'Fáb. Imp: Digital',
    'mfg_postpress_finishing': 'Fáb. Post: Terminaciones',
    'mfg_postpress_binding': 'Fáb. Post: Encuadernación',
    'mfg_default_delivery_days': 'Días de Entrega Estándar',
    'track_inventory': 'Seguimiento de Stock',
    'price_mode': 'Modo de precio',
    'sale_uom': 'U. Medida Venta',
    'purchase_uom': 'U. Medida Compra',
    'allowed_sale_uoms': 'U. Medidas Permitidas',
    'receiving_warehouse': 'Bodega Recepción',
    'product_type': 'Tipo de Producto',
    'internal_code': 'Código Interno',
    'has_variants': 'Tiene Variantes',
    'is_variable_amount': 'Monto Variable',
    'recurrence_period': 'Período Recurrencia',
    'renewal_notice_days': 'Días Aviso Renovación',
    'subscription_supplier': 'Proveedor Suscripción',
    'subscription_amount': 'Monto Suscripción',
    'subscription_start_date': 'Inicio Suscripción',
    'auto_activate_subscription': 'Activar Suscripción Auto.',
    'is_indefinite': 'Contrato Indefinido',
    'contract_end_date': 'Fin de Contrato',
    'preferred_supplier': 'Proveedor Preferido',
    'active': 'Activo',
    'list_price_gross': 'Precio de lista',
    'tax': 'Impuesto',
    'actions': 'Acciones',
    'attributes': 'Atributos',
    'availability': 'Disponibilidad',
    'select': 'Selección',
    'created_at': 'Fec. Creación',
    'updated_at': 'Últ. Actualización',
    'number': 'Folio',
    'partner_id': 'Tercero',
    'partner_name': 'Proveedor/Cliente',
    'contact_id': 'Contacto',
    'dte_type': 'Tipo Doc',
    'dte_type_display': 'Tipo Doc',
    'payment_status': 'Estado Pago',
    'pending_amount': 'Monto Pendiente',
    'sale_order_number': 'OV Asociada',
    'start_date': 'Fecha Inicio',
    'end_date': 'Fecha Fin',
    'current_stage': 'Etapa',
    'product_name': 'Producto',
    'lines_count': 'Componentes',
    'total_cost': 'Costo Total',
    'reception_status': 'Estado Recepción',
    'billing_status': 'Estado Facturación',
    'treasury_status': 'Estado Pago',
    'logistics_status': 'Estado Despacho',
    'production_status': 'Estado Producción',
    'display_id': 'Código',
    'nombre': 'Nombre',
    'prevision': 'Previsión / Salud',
    'position': 'Cargo',
    'base_salary': 'Sueldo Base',
    'employee_name': 'Empleado',
    'absence_type_display': 'Tipo',
    'days': 'Días',
    'employee': 'Empleado',
    'period_label': 'Período',
    'total_haberes': 'Haberes',
    'legal_deductions_worker': 'Descuentos Legales',
    'employer_contribution': 'Aporte Patronal',
    'other_deductions': 'Otros Descuentos',
    'advances_total': 'Anticipos',
    'net_salary': 'Sueldo Líquido',
    'remuneration_paid_status': 'Estado Remuneración',
    'previred_paid_status': 'Estado Previred',
    'payroll_display_id': 'Liquidación',
    'line_number': 'Nº Línea',
    'transaction_date': 'Fecha Transacción',
    'reconciliation_state': 'Estado Conciliación',
    'matched_payment': 'Pago Vinculado',
    'state': 'Estado',
    'partner': 'Tercero',
    'debit': 'Cargo / Debe',
    'credit': 'Abono / Haber',
    'values': 'Valores',
    // Accounting
    'account_type': 'Tipo',
    'debit_total': 'Debe',
    'credit_total': 'Haber',
    'periods_summary': 'Periodos',
    'is_manual': 'Origen',
    'total_debit': 'Total Débito',
    'contact_display_name': 'Contacto',
    'cost_center_name': 'Centro de Costo',
    'accounting_account_code': 'Cuenta Contable',
    // Contacts
    'active_roles': 'Roles',
    // Credits
    'credit_risk_level': 'Riesgo',
    'credit_limit': 'Límite',
    'credit_balance_used': 'Utilizado',
    'current': 'Vigente',
    'overdue': 'En Mora',
    'credit_last_evaluated': 'Bloqueado desde',
    'effective_total': 'Total',
    'paid_amount': 'Pagado',
    'credit_assignment_origin': 'Origen',
    'document': 'N° Documento',
    // Finance / Bank Reconciliation
    'treasury_account_name': 'Cuenta',
    'statement_date': 'Fecha',
    'opening_balance': 'Apertura',
    'closing_balance': 'Cierre',
    'total_lines': 'Líneas',
    'reconciliation_progress': 'Progreso',
    'movement_type': 'Tipo',
    // HR
    'contact_detail': 'Contacto',
    'department': 'Dpto.',
    'afp_detail': 'Previsión',
    'salud_type_display': 'Salud',
    'absence_type': 'Tipo',
    // Inventory
    'category_name': 'Categoría',
    'stock_qty': 'Stock',
    'qty_reserved': 'Reservado',
    'qty_available': 'Disponible',
    'total_value': 'Valorización',
    'created_by_name': 'Creado por',
    'counted_products': 'Progreso',
    'total_products': 'Total',
    'products_with_difference': 'Diferencias',
    'product_code': 'Código',
    'flow_display': 'Origen → Destino',
    'source_location_name': 'Origen',
    'destination_location_name': 'Destino',
    'next_payment_date': 'Próximo Pago',
    'recurrence_display': 'Frecuencia',
    'parent_name': 'Categoría Padre',
    'value_count': 'Valores',
    'rule_type_display': 'Tipo',
    'uom_type': 'Tipo',
    'ratio': 'Ratio',
    // Production
    'product_description': 'Descripción del Trabajo',
    // Purchasing
    'receipt_date': 'Entrega Esperada',
    // Sales
    'channel_display': 'Canal',
    'workflow': 'Resumen',
    'payment_terminal_device_name': 'Terminal de cobro',
    'payment_methods': 'Métodos',
    'user_name': 'Cajero',
    'terminal_name': 'Caja POS',
    'opened_at': 'Apertura',
    'closed_at': 'Cierre',
    'total_sales': 'Ventas',
    // Settings
    'full_name': 'Nombre',
    'groups': 'Grupos',
    'user_count': 'Miembros',
    // Tax
    'period_display': 'Periodo',
    'vat_to_pay': 'Impuesto Determinado',
    // Treasury
    'account_type_display': 'Tipo de Cuenta Contable',
    'account_name': 'Cuenta Contable',
    'bank_name': 'Nombre del Banco',
    'current_balance': 'Saldo Actual',
    'method_type_display': 'Categoría Operativa',
    'serial_number': 'N° Serie',
    'supported_methods': 'Métodos Soportados',
    'receivable_account_name': 'Cuenta de Recaudación',
    'sales_date': 'Fecha de Venta',
    'transaction_count': 'Transacciones',
    'commission_total': 'Comisión',
    'check_number': 'N° Cheque',
    'sale_order_display': 'OV Asociada',
    'lender_name': 'Banco',
    'principal': 'Capital',
    'interest_rate': 'Tasa de interés',
    'outstanding_balance': 'Saldo Insoluto',
    'term_months': 'Plazo',
    'next_due_date': 'Próx. Vto.',
    'principal_amount': 'Capital',
    'interest_amount': 'Interés',
    'insurance_amount': 'Seguro',
    'used_amount': 'Monto Utilizado',
    'available_amount': 'Monto Disponible',
    'utilization_rate': 'Uso %',
    'period_month': 'Período',
    'billed_amount': 'Facturado',
    // Manual columns (without meta.title)
    'total_descuentos': 'Descuentos',
    'typeLabel': 'Tipo',
    'statusKey': 'Estado',
    'budgeted': 'Presupuestado',
    'actual': 'Real',
    'percentage': 'Ejecución',
    'theoretical_qty': 'Stock Teórico',
    'counted_qty': 'Stock Real',
    'difference': 'Diferencia',
    'progress': 'Progreso',
    'differences': 'Diferencias',
    'applies_to': 'Aplica a',
    'condition': 'Condición',
    'value': 'Valor',
    'validity': 'Vigencia',
    'job_type_display': 'Tipo',
    'title': 'Título',
    'progress_percent': 'Progreso',
    'entity_label': 'Entidad',
    'action_type_label': 'Acción',
    'source': 'Origen',
    'year': 'Ejercicio',
    'periods': 'Periodos',
    'transaction_type': 'Operación',
    'balance_after': 'Saldo',
    'from_account': 'Cuentas',
  };

  if (exactMap[lowerField]) return exactMap[lowerField];

  const partialMap: Record<string, string> = {
    'date': 'fecha', 'amount': 'monto', 'price': 'precio', 'cost': 'costo',
    'name': 'nombre', 'status': 'estado', 'type': 'tipo', 'channel': 'canal',
    'stage': 'etapa', 'reference': 'referencia', 'user': 'usuario',
    'customer': 'cliente', 'supplier': 'proveedor', 'product': 'producto',
    'company': 'empresa', 'address': 'dirección', 'phone': 'teléfono',
    'email': 'correo', 'city': 'ciudad', 'country': 'país', 'tax': 'impuesto',
    'discount': 'descuento', 'total': 'total', 'qty': 'cantidad',
    'quantity': 'cantidad', 'number': 'número', 'code': 'código',
    'category': 'categoría', 'warehouse': 'bodega', 'location': 'ubicación',
    'payment': 'pago', 'invoice': 'factura', 'order': 'pedido', 'sale': 'venta',
    'purchase': 'compra', 'delivery': 'entrega', 'receipt': 'recepción',
    'subtotal': 'subtotal', 'is': 'es', 'has': 'tiene', 'can': 'puede',
    'be': 'ser', 'purchased': 'comprado', 'sold': 'vendido', 'tracked': 'seguido',
    'advanced': 'avanzada', 'manufacturing': 'fabricación', 'mfg': 'fáb.',
    'auto': 'auto', 'finalize': 'finalizar', 'uom': 'u.m.', 'variant': 'variante'
  };

  const humanized = lowerField.replace(/_/g, ' ');
  const words = humanized.split(' ').map(w => partialMap[w] || w);

  return words.join(' ').replace(/\b\w/g, l => l.toUpperCase());
}

export function translateProductType(type: string): string {
  const map: Record<string, string> = {
    'CONSUMABLE': 'Consumible',
    'STORABLE': 'Almacenable',
    'MANUFACTURABLE': 'Fabricable',
    'SERVICE': 'Servicio',
    'SUBSCRIPTION': 'Suscripción',
  }
  return map[type.toUpperCase()] || type
}

export function translatePaymentMethod(method: string | null | undefined): string {
  if (!method) return '-';
  const map: Record<string, string> = {
    'CASH': 'Efectivo',
    'CARD': 'Tarjeta',
    'CARD_TERMINAL': 'Tarjeta (terminal de cobro)',
    'CREDIT_CARD': 'T. Crédito',
    'DEBIT_CARD': 'T. Débito',
    'TRANSFER': 'Transferencia',
    'CHECK': 'Cheque',
    'CREDIT': 'Crédito',
    'CREDIT_BALANCE': 'Saldo a Favor',
    'WRITE_OFF': 'Castigo',
  }
  return map[method.toUpperCase()] || method
}




export function formatBytes(bytes: number, decimals = 2) {
  if (!+bytes) return '0 Bytes'

  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB']

  const i = Math.floor(Math.log(bytes) / Math.log(k))

  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`
}
/**
 * Parse a date-only string (`YYYY-MM-DD`) into a local-timezone Date.
 * Avoids the UTC midnight shift that `new Date("2024-01-15")` produces
 * in negative UTC offsets (Chile UTC-3/-4).
 */
export function parseDateOnly(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function toDate(value: string | Date): Date {
  return typeof value === 'string' ? parseDateOnly(value) : value
}

export function toDateOnlyISO(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const DATE_LOCALE = 'es-CL'

/**
 * Locale-formatted date with custom Intl options (e.g. `{ day: 'numeric', month: 'short' }`).
 * Date-only strings (`YYYY-MM-DD`, or ISO datetimes when only the day matters) are parsed as
 * local dates, so the day never shifts with the timezone. Prefer `formatPlainDate` (dd/mm/yyyy)
 * when no custom shape is needed. Returns `—` for missing/invalid input.
 */
export function formatDateWith(value: string | Date | null | undefined, options: Intl.DateTimeFormatOptions): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? (/^\d{4}-\d{2}-\d{2}$/.test(value) ? parseDateOnly(value) : new Date(value)) : value
  if (isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(DATE_LOCALE, options)
}

/** Locale time of day (`HH:mm` by default) of a datetime, in the user's timezone. `—` if missing/invalid. */
export function formatTimeWith(
  value: string | Date | null | undefined,
  options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' },
): string {
  if (!value) return '—'
  const date = typeof value === 'string' ? new Date(value) : value
  if (isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString(DATE_LOCALE, options)
}

/** Local calendar day (`YYYY-MM-DD`) of a datetime string — for comparing a timestamp with a date-only field. */
export function localDayOf(datetime: string): string {
  return toDateOnlyISO(new Date(datetime))
}

export function formatPlainDate(value: string | Date | null | undefined): string {
  if (!value) return '-'

  let dateStr = ''
  if (typeof value === 'string') {
    // Handle full ISO strings (2024-04-15T...) by taking only the date part
    // This prevents the browser from applying local timezone offsets
    dateStr = value.split('T')[0]
  } else if (value instanceof Date) {
    dateStr = toDateOnlyISO(value)
  }

  if (dateStr) {
    const matches = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/)
    if (matches) {
      const [, year, month, day] = matches
      return `${day}/${month}/${year}`
    }
  }

  // Fallback for non-standard formats
  const date = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? parseDateOnly(value)
    : new Date(value)
  if (isNaN(date.getTime())) return '-'
  return date.toLocaleDateString('es-CL', { year: 'numeric', month: '2-digit', day: '2-digit' })
}

import { formatEntityDisplay } from './entity-registry'

export function formatEntity(type: string | null | undefined, number: string | number | null | undefined): string {
  if (!number) return '---'

  const typeMap: Record<string, string> = {
    'FACTURA': 'billing.invoice',
    'BOLETA': 'billing.invoice',
    'GUIA_DESPACHO': 'sales.saledelivery',
    'DELIVERY': 'sales.saledelivery',
    'SALE_ORDER': 'sales.saleorder',
    'SALE': 'sales.saleorder',
    'OV': 'sales.saleorder',
    'PURCHASE_ORDER': 'purchasing.purchaseorder',
    'PURCHASE': 'purchasing.purchaseorder',
    'OCS': 'purchasing.purchaseorder',
    'INVENTORY_MOVEMENT': 'inventory.stockmove',
    'MOV': 'inventory.stockmove',
    'JOURNAL_ENTRY': 'accounting.journalentry',
    'AS': 'accounting.journalentry',
    'PRODUCTION_ORDER': 'production.workorder',
    'OT': 'production.workorder',
    'DEPOSIT': 'treasury.treasurymovement',
    'WITHDRAWAL': 'treasury.treasurymovement',
    'TRANSFER': 'treasury.treasurymovement',
    'ADJUSTMENT': 'treasury.treasurymovement',
    'WRITE_OFF': 'treasury.treasurymovement',
  }

  const label = typeMap[type?.toUpperCase() || '']
  if (label) {
    // If it's a dynamic treasury move, we might need more context, 
    // but formatEntityDisplay will handle it if data has display_id
    return formatEntityDisplay(label, { id: number, number, display_id: number })
  }

  return number.toString()
}
