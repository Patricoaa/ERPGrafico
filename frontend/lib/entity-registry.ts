import type { ReactNode } from 'react';
import { ReceiptText, Truck, Undo2, FileText, Factory, Package, ArrowLeftRight, ArrowRightLeft, Landmark, BookOpen, Hash, Users, User, UserCheck, Book, ShoppingCart, Receipt, LayoutGrid, ClipboardCheck, Building2, Smartphone, CreditCard, Calendar, CalendarX2, Repeat, Tag, Percent, Ruler, PieChart, HandCoins, ClipboardList, PackageCheck, BarChart3, Scale, ScrollText, FileSpreadsheet, Download, type LucideIcon } from 'lucide-react';

/**
 * EntityRegistry — Central source of truth for ERP entity identity.
 * Syncs with backend SearchableEntity registry.
 */

export interface EntityMetadata {
  label: string;
  title: string;
  titlePlural: string;
  icon: LucideIcon;
  iconName: string;
  /** Optional — when present, used as fallback if API config is unavailable. */
  shortTemplate?: string;
  /** Página de fondo del tipo: la lista donde vive y sobre la que se abre su pestaña (ADR-0168). */
  listUrl: string;
  /** `modal`: la ficha se abre sobre el espacio de trabajo y no ocupa pestaña (ADR-0234). */
  presentation?: 'modal';
  /** True if the entity title is feminine (e.g. "la cuenta", "la nota") — affects prefix: "Nueva" vs "Nuevo" */
  feminine?: boolean;
    /** Default drawer subtitle / description for this entity */
    description?: string;

  /** Field to use for the main partner name in cards/headers */
  partnerField?: string | ((data: Record<string, unknown>) => string);
  /** Workflow status calculation strategy */
  workflowType?: 'order' | 'invoice' | 'note';
  /** Django codename that allows editing the entity (ADR-0170). Default: `{app}.change_{model}` from the label. */
  changePermission?: string;
  /** Card rendering configuration for workflow entities */
  cardConfig?: {
    /** Dynamic icon className — static string or function(data) */
    iconClassName?: string | ((data: Record<string, unknown>) => string | undefined)
    /** Label for the date column ("Entrega" / "Recepción") */
    dateLabel?: string | ((data: Record<string, unknown>) => string)
    /** Static icon override (when the entity variant needs a different icon than ENTITY_REGISTRY) */
    icon?: string
    /** Workflow body configuration for variant 'workflow' */
    workflow?: {
      /** Key or resolver for line items array */
      linesKey?: string | ((data: Record<string, unknown>) => Array<Record<string, unknown>>)
      /** Key or resolver for the total value */
      totalKey?: string | ((data: Record<string, unknown>) => number)
      /** Key or resolver for pending amount */
      pendingKey?: string | ((data: Record<string, unknown>) => number | undefined)
      /** Key or resolver for delivery/receipt date */
      deliveryDateKey?: string | ((data: Record<string, unknown>) => string | undefined)
      /** Label for delivery date ("Entrega") */
      dateLabel?: string
    }
  }

  // ── String subtitle templates (used by renderEntitySubtitle / renderEntitySubtitleSuffix) ──
  // These power the DRAWER/search string identity. Card subtitles come exclusively from
  // createEntityFields() meta.subtitle + auto-compose (entity-fields resolveSubtitle).

  /** @deprecated Use createEntityFields meta.subtitle.template instead */
  subtitleTemplate?: string
  /** @deprecated Use createEntityFields meta.subtitle.suffixTemplate instead */
  subtitleSuffixTemplate?: string
}

// ── Domain concepts: LdM / OT / OV (canonical UX identity) ──────────────────

export type DomainConceptKey = 'ldm' | 'ot' | 'ov';

export interface DomainConcept {
  key: DomainConceptKey;
  /** Short code used in identifiers / display templates (e.g. "LDM-{id}"). */
  code: string;
  /** Human-readable label used in UX copy (e.g. "LdM", "Orden de Trabajo", "Orden de Venta"). */
  label: string;
  /** Backend registry key backing this domain concept. */
  entityKey: string;
  /** Display title of the backing entity. */
  title: string;
  /** Plural display title used in UX copy (e.g. "Órdenes de Trabajo"). */
  pluralTitle: string;
  /** Short template for display identifiers. */
  shortTemplate: string;
}

export const DOMAIN_CONCEPTS: Record<DomainConceptKey, DomainConcept> = {
  ldm: { key: 'ldm', code: 'LDM', label: 'LdM', entityKey: 'production.bom', title: 'Lista de Materiales', pluralTitle: 'Listas de Materiales', shortTemplate: 'LDM-{id}' },
  ot: { key: 'ot', code: 'OT', label: 'Orden de Trabajo', entityKey: 'production.workorder', title: 'Orden de Trabajo', pluralTitle: 'Órdenes de Trabajo', shortTemplate: 'OT-{number}' },
  ov: { key: 'ov', code: 'OV', label: 'Orden de Venta', entityKey: 'sales.saleorder', title: 'Orden de Venta', pluralTitle: 'Órdenes de Venta', shortTemplate: 'OV-{number}' },
};

export function getDomainConcept(key: DomainConceptKey): DomainConcept {
  const concept = DOMAIN_CONCEPTS[key];
  if (!concept) throw new Error(`Unknown domain concept: ${key}`);
  return concept;
}

export function getDomainConceptLabel(key: DomainConceptKey, plural = false): string {
  const concept = getDomainConcept(key);
  if (!plural) return concept.label;
  switch (key) {
    case 'ldm': return 'Listas de Materiales';
    case 'ot': return 'Ordenes de Trabajo';
    case 'ov': return 'Ordenes de Venta';
  }
}

export function getDomainConceptTitle(key: DomainConceptKey, plural = false): string {
  const concept = getDomainConcept(key);
  return plural ? concept.pluralTitle : concept.title;
}

export function getDomainConceptCode(key: DomainConceptKey): string {
  return getDomainConcept(key).code;
}

export function getDomainConceptShortTemplate(key: DomainConceptKey): string {
  const concept = getDomainConcept(key);
  const entity = ENTITY_REGISTRY[concept.entityKey];
  return entity?.shortTemplate ?? concept.shortTemplate;
}

export type DomainConceptAction = 'create' | 'created' | 'update' | 'updated' | 'delete' | 'deleted'
  | 'duplicate' | 'duplicated' | 'annul' | 'annulled' | 'manage'
  | 'createError' | 'updateError' | 'deleteError' | 'duplicateError' | 'annulError' | 'manageError';

const DOMAIN_CONCEPT_MESSAGES: Record<DomainConceptKey, Partial<Record<DomainConceptAction, string>>> = {
  ldm: {
    create: 'Crear {subject}',
    created: '{subject} creada correctamente',
    update: 'Actualizar {subject}',
    updated: '{subject} actualizada correctamente',
    delete: 'Eliminar {subject}',
    deleted: '{subject} eliminada',
    duplicate: 'Duplicar {subject}',
    duplicated: '{subject} duplicada',
    annul: 'Anular {subject}',
    annulled: '{subject} anulada',
    manage: 'Gestión de {subject}',
    createError: 'Error al crear {subject}',
    updateError: 'Error al actualizar {subject}',
    deleteError: 'Error al eliminar {subject}',
    duplicateError: 'Error al duplicar {subject}',
    annulError: 'Error al anular {subject}',
    manageError: 'Error al gestionar {subject}',
  },
  ot: {
    create: 'Crear {subject}',
    created: '{subject} creada correctamente',
    update: 'Actualizar {subject}',
    updated: '{subject} actualizada correctamente',
    delete: 'Eliminar {subject}',
    deleted: '{subject} eliminada',
    duplicate: 'Duplicar {subject}',
    duplicated: '{subject} duplicada',
    annul: 'Anular {subject}',
    annulled: '{subject} anulada',
    manage: 'Gestión de {subject}',
    createError: 'Error al crear {subject}',
    updateError: 'Error al actualizar {subject}',
    deleteError: 'Error al eliminar {subject}',
    duplicateError: 'Error al duplicar {subject}',
    annulError: 'Error al anular {subject}',
    manageError: 'Error al gestionar {subject}',
  },
  ov: {
    create: 'Crear {subject}',
    created: '{subject} creada correctamente',
    update: 'Actualizar {subject}',
    updated: '{subject} actualizada correctamente',
    delete: 'Eliminar {subject}',
    deleted: '{subject} eliminada',
    duplicate: 'Duplicar {subject}',
    duplicated: '{subject} duplicada',
    annul: 'Anular {subject}',
    annulled: '{subject} anulada',
    manage: 'Gestión de {subject}',
    createError: 'Error al crear {subject}',
    updateError: 'Error al actualizar {subject}',
    deleteError: 'Error al eliminar {subject}',
    duplicateError: 'Error al duplicar {subject}',
    annulError: 'Error al anular {subject}',
    manageError: 'Error al gestionar {subject}',
  },
};

export function getDomainConceptMessage(concept: DomainConceptKey, action: DomainConceptAction, context?: Record<string, unknown>): string {
  const template = DOMAIN_CONCEPT_MESSAGES[concept]?.[action];
  if (!template) return '';
  const values: Record<string, unknown> = { subject: getDomainConcept(concept).title, ...context };
  return Object.entries(values).reduce((acc, [placeholder, value]) => acc.split(`{${placeholder}}`).join(String(value ?? '')), template);
}

const REGISTRY = {
  'sales.saleorder': {
    label: 'sales.saleorder',
    title: 'Orden de Venta',
    titlePlural: 'Ordenes de Venta',
    icon: ReceiptText,
    iconName: 'ReceiptText',
    feminine: true,
    description: 'Documento de venta a cliente',
    shortTemplate: 'OV-{number}',
    listUrl: '/sales/dtes/orders',
    partnerField: (data): string => {
      const customerName = data.customer_name
      if (customerName && typeof customerName === 'object') {
        return String((customerName as Record<string, unknown>).name ?? '')
      }
      return String(customerName ?? data.partner_name ?? '---')
    },
    workflowType: 'order',
    cardConfig: {
      dateLabel: 'Entrega',
      workflow: {
        linesKey: 'lines',
        totalKey: (d) => parseFloat(String(d.total || 0)),
        pendingKey: (d) => { const t = parseFloat(String(d.total || 0)); const p = parseFloat(String(d.pending_amount || 0)); return t > 0 && p > 0 ? p : undefined },
        deliveryDateKey: 'delivery_date',
        dateLabel: 'Entrega',
      },
    },
  },
  'sales.saledelivery': {
    label: 'sales.saledelivery',
    title: 'Guía de Despacho',
    titlePlural: 'Guías de Despacho',
    icon: Truck,
    iconName: 'Truck',
    feminine: true,
    description: 'Registro de despacho de mercadería',
    shortTemplate: 'DES-{number}',
    listUrl: '/sales/dtes/fulfillment',
    partnerField: 'partner_name',
  },
  'sales.salereturn': {
    label: 'sales.salereturn',
    title: 'Devolución',
    titlePlural: 'Devoluciones',
    icon: Undo2,
    iconName: 'Undo2',
    feminine: true,
    description: 'Anulación total o parcial de una venta',
    shortTemplate: 'DEV-{number}',
    listUrl: '/sales/dtes/fulfillment',
    partnerField: 'partner_name',
  },
  'purchasing.purchaseorder': {
    label: 'purchasing.purchaseorder',
    title: 'Orden de Compra',
    titlePlural: 'Ordenes de Compra',
    icon: ShoppingCart,
    iconName: 'ShoppingCart',
    feminine: true,
    description: 'Solicitud de compra a proveedor',
    shortTemplate: 'OCS-{number}',
    listUrl: '/purchasing/dtes/orders',
    partnerField: 'supplier_name',
    workflowType: 'order',
    cardConfig: {
      iconClassName: 'text-info bg-info/10',
      dateLabel: 'Recepción',
      workflow: {
        linesKey: 'lines',
        totalKey: (d) => parseFloat(String(d.total || d.effective_total || d.balance || 0)),
        pendingKey: (d) => { const t = parseFloat(String(d.total || d.effective_total || d.balance || 0)); const p = parseFloat(String(d.pending_amount || 0)); return t > 0 && p > 0 ? p : undefined },
        deliveryDateKey: (d) => String(d.delivery_date || d.receipt_date || ''),
        dateLabel: 'Recepción',
      },
    },
  },
  'billing.invoice': {
    label: 'billing.invoice',
    title: 'Factura/DTE',
    titlePlural: 'Facturas/DTEs',
    icon: FileText,
    iconName: 'FileText',
    feminine: true,
    description: 'Documento tributario electrónico',
    shortTemplate: 'FAC-{number}',
    listUrl: '/sales/dtes',
    partnerField: (data) => String(data.partner_name ?? data.customer_name ?? data.supplier_name ?? '---'),
    workflowType: 'invoice',
    cardConfig: {
      iconClassName: (data) => ['NOTA_CREDITO', 'NOTA_DEBITO'].includes(String(data.dte_type ?? ''))
        ? 'text-warning-text bg-warning/10'
        : undefined,
      dateLabel: 'Entrega',
      workflow: {
        linesKey: 'lines',
        totalKey: (d) => parseFloat(String(d.total || 0)),
        pendingKey: (d) => { const t = parseFloat(String(d.total || 0)); const p = parseFloat(String(d.pending_amount || 0)); return t > 0 && p > 0 ? p : undefined },
        deliveryDateKey: 'delivery_date',
        dateLabel: 'Entrega',
      },
    },
  },
  'production.workorder': {
    label: 'production.workorder',
    title: 'Orden de Trabajo',
    titlePlural: 'Ordenes de Trabajo',
    icon: Factory,
    iconName: 'Factory',
    feminine: true,
    description: 'Instrucción de fabricación o servicio',
    shortTemplate: 'OT-{number}',
    listUrl: '/production/orders',
    partnerField: 'name',
    workflowType: 'order',
    presentation: 'modal',
  },
  'production.bom': {
    label: 'production.bom',
    title: 'Lista de Materiales',
    titlePlural: 'Listas de Materiales',
    icon: ClipboardList,
    iconName: 'ClipboardList',
    feminine: true,
    description: 'Lista de materiales y componentes',
    shortTemplate: 'LDM-{id}',
    listUrl: '/inventory/products?v=manufacturable&product_type=MANUFACTURABLE',
    changePermission: 'production.change_billofmaterials',
  },
  'inventory.stockmove': {
    label: 'inventory.stockmove',
    title: 'Movimiento de Stock',
    titlePlural: 'Kardex',
    icon: ArrowLeftRight,
    iconName: 'ArrowLeftRight',
    description: 'Entrada o salida de existencias',
    shortTemplate: 'MOV-{id}',
    listUrl: '/inventory/operations/stock',
  },
  'inventory.inventorydocument': {
    label: 'inventory.inventorydocument',
    title: 'Documento de Inventario',
    titlePlural: 'Documentos de Inventario',
    icon: FileText,
    iconName: 'FileText',
    feminine: true,
    description: 'Recepción, entrega o transferencia de mercadería',
    shortTemplate: 'INV-{id}',
    listUrl: '/inventory/operations/manual-operations',
  },
  'inventory.product': {
    label: 'inventory.product',
    title: 'Producto',
    titlePlural: 'Productos',
    icon: Package,
    iconName: 'Package',
    description: 'Bien o servicio comercializable',

    shortTemplate: 'PRD-{id}',
    listUrl: '/inventory/products',
  },
  'inventory.subscription': {
    label: 'inventory.subscription',
    title: 'Suscripción',
    titlePlural: 'Suscripciones',
    icon: Repeat,
    iconName: 'Repeat',
    feminine: true,
    description: 'Suscripción a un servicio recurrente con un proveedor',
    shortTemplate: 'SUB-{id}',
    listUrl: '/purchasing/subscriptions',
    partnerField: 'customer_name',
  },
  'inventory.warehouse': {
    label: 'inventory.warehouse',
    title: 'Bodega',
    titlePlural: 'Bodegas',
    icon: Building2,
    iconName: 'Building2',
    feminine: true,
    description: 'Ubicación física de almacenaje',
    shortTemplate: '{code}',
    listUrl: '/inventory/operations/warehouses',
    changePermission: 'inventory.change_warehouse',
  },
  'inventory.attribute': {
    label: 'inventory.attribute',
    title: 'Atributo',
    changePermission: 'inventory.change_productattribute',
    titlePlural: 'Atributos',
    icon: Tag,
    iconName: 'Tag',
    description: 'Propiedad variable de un producto',
    shortTemplate: '{name}',
    listUrl: '/inventory/products/attributes',
  },
  'inventory.stockreport': {
    label: 'inventory.stockreport',
    title: 'Existencias',
    titlePlural: 'Reportes de Stock',
    icon: BarChart3,
    iconName: 'BarChart3',
    description: 'Informe de existencias actuales',
    shortTemplate: '{name}',
    listUrl: '/inventory/operations/stock',
  },
  'treasury.loaninstallment': {
    label: 'treasury.loaninstallment',
    title: 'Cuota de Crédito',
    titlePlural: 'Cuotas de Crédito',
    icon: Calendar,
    iconName: 'Calendar',
    feminine: true,
    description: 'Pago periódico de un crédito',
    shortTemplate: 'CUO-{id}',
    listUrl: '/treasury/bank-center/loans',
    partnerField: (data) => String(data.loan_display_id ?? '---'),
  },
  'treasury.cardpurchasegroup': {
    label: 'treasury.cardpurchasegroup',
    title: 'Compra en Cuotas',
    titlePlural: 'Compras en Cuotas',
    icon: ShoppingCart,
    iconName: 'ShoppingCart',
    feminine: true,
    description: 'Compra fraccionada en cuotas',
    shortTemplate: '{group_display_id}',
    listUrl: '/treasury/bank-center',
  },
  'treasury.creditcardstatement': {
    label: 'treasury.creditcardstatement',
    title: 'Estado de Cuenta Tarjeta',
    titlePlural: 'Estados de Cuenta Tarjeta',
    icon: CreditCard,
    iconName: 'CreditCard',
    description: 'Resumen de movimientos de tarjeta',
    shortTemplate: 'EST-{id}',
    listUrl: '/treasury/bank-center',
    partnerField: (data) => String(data.card_account_name ?? '---'),
  },
  'treasury.unbilled-charge': {
    label: 'treasury.unbilled-charge',
    title: 'Cargo No Facturado',
    titlePlural: 'Cargos No Facturados',
    icon: Receipt,
    iconName: 'Receipt',
    description: 'Cargo pendiente de facturación en tarjeta',
    shortTemplate: 'CNF-{id}',
    listUrl: '/treasury/bank-center',
  },
  'treasury.treasurymovement': {
    label: 'treasury.treasurymovement',
    title: 'Movimiento de Tesorería',
    titlePlural: 'Movimientos de Tesorería',
    icon: ArrowRightLeft,
    iconName: 'ArrowRightLeft',
    description: 'Transacción de fondos',
    shortTemplate: 'TES-{id}',
    listUrl: '/treasury/operaciones/movements',
  },
  'accounting.fiscalyear': {
    label: 'accounting.fiscalyear',
    title: 'Ejercicio Contable',
    titlePlural: 'Ejercicios Contables',
    icon: Calendar,
    iconName: 'Calendar',
    description: 'Período contable anual',
    shortTemplate: 'EJ-{year}',
    listUrl: '/accounting/closures',
  },
  'accounting.rcvdocument': {
    label: 'accounting.rcvdocument',
    title: 'Documento RCV',
    titlePlural: 'Documentos RCV',
    icon: FileSpreadsheet,
    iconName: 'FileSpreadsheet',
    feminine: false,
    description: 'Documento del Registro de Compras y Ventas del SII (solo lectura)',
    shortTemplate: 'RCV-{id}',
    listUrl: '/accounting/rcv/purchases',
  },
  'accounting.rcvimport': {
    label: 'accounting.rcvimport',
    title: 'Importación RCV',
    titlePlural: 'Importaciones RCV',
    icon: Download,
    iconName: 'Download',
    feminine: true,
    description: 'Importación del Registro de Compras y Ventas desde el SII (solo lectura)',
    shortTemplate: 'IRCV-{id}',
    listUrl: '/accounting/rcv/imports',
  },
  'accounting.account': {
    label: 'accounting.account',
    title: 'Cuenta Contable',
    titlePlural: 'Plan de Cuentas',
    icon: Book,
    iconName: 'Book',
    feminine: true,
    description: 'Código contable del plan de cuentas',
    shortTemplate: '{code}',
    listUrl: '/accounting/ledger',
  },
  'accounting.budget': {
    label: 'accounting.budget',
    title: 'Presupuesto',
    titlePlural: 'Presupuestos',
    icon: PieChart,
    iconName: 'PieChart',
    description: 'Proyección financiera',
    shortTemplate: 'BUD-{id}',
    listUrl: '/finances/budgets/list',
  },
  'accounting.journalentry': {
    label: 'accounting.journalentry',
    title: 'Asiento Contable',
    titlePlural: 'Libro Diario',
    icon: Hash,
    iconName: 'Hash',
    description: 'Registro contable de movimientos',
    shortTemplate: 'AS-{number}',
    listUrl: '/accounting/entries',
  },
  'tax.taxperiod': {
    label: 'tax.taxperiod',
    title: 'Período Tributario',
    titlePlural: 'Períodos Tributarios',
    icon: Calendar,
    iconName: 'Calendar',
    description: 'Período impositivo mensual',
    shortTemplate: '{month_display}-{year}',
    listUrl: '/accounting/closures',
  },
  'contacts.contact': {
    label: 'contacts.contact',
    title: 'Contacto',
    titlePlural: 'Contactos',
    icon: Users,
    iconName: 'Users',
    description: 'Persona o entidad del registro de partners',
    shortTemplate: 'CON-{id}',
    listUrl: '/contacts',
  },
  'hr.employee': {
    label: 'hr.employee',
    title: 'Empleado',
    titlePlural: 'Empleados',
    icon: UserCheck,
    iconName: 'UserCheck',
    description: 'Trabajador registrado en RRHH',
    shortTemplate: 'EMP-{id}',
    listUrl: '/hr/employees',
  },
  'hr.absence': {
    label: 'hr.absence',
    title: 'Inasistencia',
    changePermission: 'hr.change_absence',
    titlePlural: 'Inasistencias',
    icon: CalendarX2,
    iconName: 'CalendarX2',
    feminine: true,
    description: 'Ausencia o permiso del empleado',
    shortTemplate: 'AUS-{id}',
    listUrl: '/hr/absences',
    partnerField: 'employee_name',
  },
  'hr.payroll': {
    label: 'hr.payroll',
    title: 'Liquidación de Sueldo',
    titlePlural: 'Liquidaciones de Sueldo',
    icon: Receipt,
    iconName: 'Receipt',
    feminine: true,
    description: 'Cálculo mensual de remuneraciones',
    shortTemplate: 'LIQ-{id}',
    listUrl: '/hr/payrolls',
  },
  'hr.employeemovement': {
    label: 'hr.employeemovement',
    title: 'Movimiento con Empleado',
    titlePlural: 'Movimientos con Empleados',
    changePermission: 'hr.change_employeemovement',
    icon: HandCoins,
    iconName: 'HandCoins',
    description: 'Pago de remuneración, anticipo o préstamo al empleado',
    shortTemplate: 'MOV-{id}',
    listUrl: '/hr/movements',
  },
  'workflow.task': {
    label: 'workflow.task',
    title: 'Tarea',
    titlePlural: 'Tareas',
    icon: ClipboardCheck,
    iconName: 'ClipboardCheck',
    feminine: true,
    description: 'Actividad pendiente de un flujo de trabajo',
    shortTemplate: 'TASK-{id}',
    listUrl: '/settings/workflow/tasks',
  },
  'finance.payment': {
    label: 'finance.payment',
    title: 'Pago',
    titlePlural: 'Pagos',
    icon: Receipt,
    iconName: 'Receipt',
    description: 'Transferencia o desembolso de fondos',
    shortTemplate: 'PAY-{id}',
    listUrl: '/finances',
  },
  'core.user': {
    label: 'core.user',
    title: 'Usuario',
    titlePlural: 'Usuarios',
    icon: User,
    iconName: 'User',
    description: 'Cuenta de acceso al sistema',
    shortTemplate: '{username}',
    listUrl: '/security/users',
  },
  'settings.group': {
    label: 'settings.group',
    title: 'Grupo',
    changePermission: 'auth.change_group',
    titlePlural: 'Grupos',
    icon: Users,
    iconName: 'Users',
    description: 'Conjunto de usuarios con permisos comunes',
    shortTemplate: '{name}',
    listUrl: '/security/users/groups',
  },
  'contacts.partner': {
    label: 'contacts.partner',
    title: 'Socio',
    titlePlural: 'Socios',
    icon: UserCheck,
    iconName: 'UserCheck',
    description: 'Socio colaborador con participación en resultados',
    shortTemplate: '{name}',
    listUrl: '/finances/partners',
  },

  // ── Purchasing (missing entities) ──────────────────────────────────────
  'purchasing.purchasereceipt': {
    label: 'purchasing.purchasereceipt',
    title: 'Recepción de Compra',
    titlePlural: 'Recepciones de Compra',
    icon: PackageCheck,
    iconName: 'PackageCheck',
    feminine: true,
    description: 'Ingreso de mercadería comprada',
    shortTemplate: 'REC-{number}',
    listUrl: '/purchasing/dtes/fulfillment',
    partnerField: 'supplier_name',
  },
  'purchasing.purchasereturn': {
    label: 'purchasing.purchasereturn',
    title: 'Devolución de Compra',
    titlePlural: 'Devoluciones de Compra',
    icon: Undo2,
    iconName: 'Undo2',
    feminine: true,
    description: 'Devolución de mercadería al proveedor',
    shortTemplate: 'DEV-{number}',
    listUrl: '/purchasing/dtes/fulfillment',
    partnerField: 'supplier_name',
  },

  // ── Tax ────────────────────────────────────────────────────────────────
  'tax.accountingperiod': {
    label: 'tax.accountingperiod',
    title: 'Período Contable',
    titlePlural: 'Períodos Contables',
    icon: Calendar,
    iconName: 'Calendar',
    description: 'Período contable mensual',
    shortTemplate: 'PER-{id}',
    listUrl: '/accounting/closures',
  },
  'tax.fiscalmatch': {
    label: 'tax.fiscalmatch',
    title: 'Cuadre',
    titlePlural: 'Cuadres',
    icon: Scale,
    iconName: 'Scale',
    feminine: false,
    description: 'Grupo de cuadre: documento ERP, pagos TUU y registro RCV del SII',
    listUrl: '/accounting/rcv/cuadre',
    changePermission: 'tax.change_taxperiod',
  },
  'tax.f29declaration': {
    label: 'tax.f29declaration',
    title: 'Declaración F29',
    titlePlural: 'Declaraciones F29',
    icon: FileText,
    iconName: 'FileText',
    feminine: true,
    description: 'Declaración mensual de IVA',
    shortTemplate: 'F29-{id}',
    listUrl: '/accounting/closures',
  },

  // ── Contacts (partner entities) ────────────────────────────────────────
  'contacts.profitdistributionresolution': {
    label: 'contacts.profitdistributionresolution',
    title: 'Resolución de Distribución',
    titlePlural: 'Resoluciones de Distribución',
    icon: PieChart,
    iconName: 'PieChart',
    feminine: true,
    description: 'Distribución de utilidades entre socios',
    shortTemplate: 'RD-{id}',
    listUrl: '/finances/partners',
  },

  // ── Treasury (missing entities) ────────────────────────────────────────
  'treasury.bank': {
    label: 'treasury.bank',
    title: 'Banco',
    changePermission: 'treasury.change_bank',
    titlePlural: 'Bancos',
    icon: Landmark,
    iconName: 'Landmark',
    description: 'Institución financiera registrada',

    shortTemplate: '{name}',
    listUrl: '/treasury/bank-center',
  },
  'treasury.paymentmethod': {
    label: 'treasury.paymentmethod',
    title: 'Método de Pago',
    changePermission: 'treasury.change_paymentmethod',
    titlePlural: 'Métodos de Pago',
    icon: CreditCard,
    iconName: 'CreditCard',
    description: 'Forma de pago configurada',
    shortTemplate: '{name}',
    listUrl: '/treasury/operaciones/methods',
  },
  'treasury.treasuryaccount': {
    label: 'treasury.treasuryaccount',
    title: 'Cuenta de Tesorería',
    titlePlural: 'Cuentas de Tesorería',
    icon: Landmark,
    iconName: 'Landmark',
    feminine: true,
    description: 'Cuenta bancaria o de efectivo',

    shortTemplate: '{code}',
    listUrl: '/treasury/operaciones/accounts',
  },
  'treasury.bankstatement': {
    label: 'treasury.bankstatement',
    title: 'Cartola Bancaria',
    titlePlural: 'Cartolas Bancarias',
    icon: BookOpen,
    iconName: 'BookOpen',
    feminine: true,
    description: 'Extracto bancario importado',
    shortTemplate: 'CAR-{id}',
    listUrl: '/treasury/bank-center/reconciliation',
  },
  'treasury.check': {
    label: 'treasury.check',
    title: 'Cheque',
    titlePlural: 'Cheques',
    icon: FileText,
    iconName: 'FileText',
    description: 'Documento de pago diferido',
    shortTemplate: 'CHQ-{number}',
    listUrl: '/treasury/operaciones/checks',
  },
  'treasury.bankloan': {
    label: 'treasury.bankloan',
    title: 'Crédito Bancario',
    titlePlural: 'Créditos Bancarios',
    icon: HandCoins,
    iconName: 'HandCoins',
    description: 'Préstamo otorgado por una entidad financiera',
    shortTemplate: 'CRE-{code}',
    listUrl: '/treasury/bank-center/loans',
  },
  'treasury.creditline': {
    label: 'treasury.creditline',
    title: 'Línea de Crédito',
    changePermission: 'treasury.change_creditline',
    titlePlural: 'Líneas de Crédito',
    icon: ScrollText,
    iconName: 'ScrollText',
    feminine: true,
    description: 'Límite de financiamiento disponible',
    shortTemplate: 'CL-{code}',
    listUrl: '/treasury/bank-center',
  },
  'treasury.cardpendingcharge': {
    label: 'treasury.cardpendingcharge',
    title: 'Cargo No Facturado',
    titlePlural: 'Cargos No Facturados',
    icon: CreditCard,
    iconName: 'CreditCard',
    description: 'Cargo pendiente de facturación en tarjeta',
    shortTemplate: 'CHG-{id}',
    listUrl: '/treasury/bank-center/cards/unbilled',
  },
  'treasury.terminal': {
    label: 'treasury.terminal',
    title: 'Caja POS',
    titlePlural: 'Cajas POS',
    icon: Smartphone,
    iconName: 'Smartphone',
    description: 'Equipo POS o punto de venta',
    shortTemplate: '{name}',
    listUrl: '/treasury/bank-center',
  },
  'treasury.posterminal': {
    label: 'treasury.posterminal',
    title: 'Caja POS',
    titlePlural: 'Cajas POS',
    icon: Smartphone,
    iconName: 'Smartphone',
    feminine: true,
    description: 'Equipo POS o punto de venta',
    shortTemplate: '{code}',
    listUrl: '/sales/pos/cajas',
  },
  'treasury.possession': {
    label: 'treasury.possession',
    title: 'Sesión de POS',
    titlePlural: 'Sesiones de POS',
    icon: Smartphone,
    iconName: 'Smartphone',
    description: 'Periodo de apertura y cierre de una Caja POS',
    shortTemplate: '{id_display}',
    listUrl: '/sales/sessions',
  },
  'treasury.terminalprovider': {
    label: 'treasury.terminalprovider',
    title: 'Proveedor de terminal de cobro',
    changePermission: 'treasury.change_paymentterminalprovider',
    titlePlural: 'Proveedores de terminal de cobro',
    icon: Building2,
    iconName: 'Building2',
    description: 'Empresa de servicios de pago',
    shortTemplate: '{name}',
    listUrl: '/treasury/bank-center',
  },
  'treasury.terminaldevice': {
    label: 'treasury.terminaldevice',
    title: 'Terminal de cobro',
    changePermission: 'treasury.change_paymentterminaldevice',
    titlePlural: 'Terminales de cobro',
    icon: Smartphone,
    iconName: 'Smartphone',
    description: 'Terminal de cobro con tarjeta vinculado a un proveedor',
    shortTemplate: 'DEV-{id}',
    listUrl: '/treasury/bank-center',
  },
  'treasury.terminalsyncrun': {
    label: 'treasury.terminalsyncrun',
    title: 'Importación de ventas TUU',
    titlePlural: 'Importaciones de ventas TUU',
    icon: Download,
    iconName: 'Download',
    feminine: true,
    description: 'Ejecución de sincronización de ventas desde el proveedor del terminal de cobro (solo lectura)',
    shortTemplate: 'SYNC-{id}',
    listUrl: '/treasury/terminal-cobro/imports',
  },
  'treasury.terminalsale': {
    label: 'treasury.terminalsale',
    title: 'Venta de terminal de cobro',
    titlePlural: 'Ventas de terminal de cobro',
    icon: Receipt,
    iconName: 'Receipt',
    feminine: true,
    description: 'Venta sincronizada desde el proveedor del terminal de cobro (solo lectura)',
    shortTemplate: 'TCV-{sale_id}',
    listUrl: '/treasury/terminal-cobro/sales',
  },
  'treasury.terminalsettlement': {
    label: 'treasury.terminalsettlement',
    title: 'Abono de terminal de cobro',
    titlePlural: 'Abonos de terminal de cobro',
    icon: HandCoins,
    iconName: 'HandCoins',
    feminine: false,
    description: 'Depósito del proveedor del terminal de cobro: agrupa los pagos de sus ventas (ADR-0224)',
    shortTemplate: 'ABO-{external_id}',
    listUrl: '/treasury/terminal-cobro/settlements',
  },
  'treasury.terminalsettlementadjustment': {
    label: 'treasury.terminalsettlementadjustment',
    title: 'Ajuste de abono',
    titlePlural: 'Ajustes de abonos',
    icon: Scale,
    iconName: 'Scale',
    feminine: false,
    description: 'Incidencia de un abono de terminal ya confirmado: pago tardío o venta anulada tras abonar (ADR-0224)',
    shortTemplate: 'AJA-{id}',
    listUrl: '/treasury/terminal-cobro/settlements?vista=ajustes',
  },
  'treasury.transfer': {
    label: 'treasury.transfer',
    title: 'Traspaso',
    titlePlural: 'Traspasos',
    icon: ArrowLeftRight,
    iconName: 'ArrowLeftRight',
    description: 'Movimiento de fondos entre cuentas',
    shortTemplate: 'TRF-{id}',
    listUrl: '/treasury/bank-center/movements',
  },

  // ── HR (missing entities) ──────────────────────────────────────────────
  'hr.payrollconcept': {
    label: 'hr.payrollconcept',
    title: 'Concepto de Nómina',
    changePermission: 'hr.change_payrollconcept',
    titlePlural: 'Conceptos de Nómina',
    icon: ClipboardList,
    iconName: 'ClipboardList',
    description: 'Ítem configurable de liquidación',
    shortTemplate: 'CON-LIQ-{id}',
    listUrl: '/hr/payrolls/concepts',
  },

  // ── Inventory (missing entities) ───────────────────────────────────────
  'inventory.category': {
    label: 'inventory.category',
    title: 'Categoría',
    changePermission: 'inventory.change_productcategory',
    titlePlural: 'Categorías',
    icon: LayoutGrid,
    iconName: 'LayoutGrid',
    feminine: true,
    description: 'Agrupación de productos',
    shortTemplate: 'CAT-{id}',
    listUrl: '/inventory/products/categories',
  },
  'inventory.uom': {
    label: 'inventory.uom',
    title: 'Unidad de Medida',
    titlePlural: 'Unidades de Medida',
    icon: Ruler,
    iconName: 'Ruler',
    feminine: true,
    description: 'Unidad de medida para productos',
    shortTemplate: '{name}',
    listUrl: '/inventory/products/uoms/units',
    changePermission: 'inventory.change_uom',
  },
  'inventory.uomcategory': {
    label: 'inventory.uomcategory',
    title: 'Categoría de Medida',
    changePermission: 'inventory.change_uomcategory',
    titlePlural: 'Categorías de Medida',
    icon: Scale,
    iconName: 'Scale',
    feminine: true,
    description: 'Agrupación de unidades de medida',
    shortTemplate: '{name}',
    listUrl: '/inventory/products/uoms/categories',
  },
  'inventory.pricingrule': {
    label: 'inventory.pricingrule',
    title: 'Regla de Precio',
    titlePlural: 'Reglas de Precio',
    icon: Percent,
    iconName: 'Percent',
    feminine: true,
    description: 'Regla de cálculo de precio',
    shortTemplate: 'REG-{id}',
    listUrl: '/inventory/products',
  },

  // ── Contacts (partner entities) ────────────────────────────────────────
  'contacts.partnertransaction': {
    label: 'contacts.partnertransaction',
    title: 'Transacción de Socio',
    titlePlural: 'Transacciones de Socios',
    icon: ArrowRightLeft,
    iconName: 'ArrowRightLeft',
    feminine: true,
    description: 'Movimiento de capital de socio',
    shortTemplate: 'PT-{id}',
    listUrl: '/finances/partners',
  },

  // ── POS ────────────────────────────────────────────────────────────────
  'pos.session': {
    label: 'pos.session',
    title: 'Sesión POS',
    titlePlural: 'Sesiones POS',
    icon: ShoppingCart,
    iconName: 'ShoppingCart',
    feminine: true,
    description: 'Jornada de caja registradora',
    shortTemplate: 'POS-{id}',
    listUrl: '/sales/pos/cajas',
  },

  // ── Missing entity labels (subtitle centralization) ──────────────────────
  'settings.user': {
    label: 'settings.user',
    title: 'Usuario',
    titlePlural: 'Usuarios',
    icon: User,
    iconName: 'User',
    description: 'Usuario del sistema',
    shortTemplate: '{username}',
    listUrl: '/settings/users',
  },
  'billing.purchaseinvoice': {
    label: 'billing.purchaseinvoice',
    title: 'Factura de Compra',
    titlePlural: 'Facturas de Compra',
    icon: Receipt,
    iconName: 'Receipt',
    feminine: true,
    description: 'Factura emitida por un proveedor',
    shortTemplate: 'FC-{id}',
    listUrl: '/purchasing/dtes',
  },
  'treasury.cashmovement': {
    label: 'treasury.cashmovement',
    title: 'Movimiento de Caja',
    titlePlural: 'Movimientos de Caja',
    icon: HandCoins,
    iconName: 'HandCoins',
    description: 'Entrada o salida de efectivo',
    shortTemplate: 'MC-{id}',
    listUrl: '/treasury/operaciones/movements',
  },
  'treasury.bankmovement': {
    label: 'treasury.bankmovement',
    title: 'Movimiento Bancario',
    titlePlural: 'Movimientos Bancarios',
    icon: ArrowLeftRight,
    iconName: 'ArrowLeftRight',
    description: 'Transacción bancaria registrada',
    shortTemplate: 'MB-{id}',
    listUrl: '/treasury/operaciones/movements',
  },
  'inventory.inventorycount': {
    label: 'inventory.inventorycount',
    title: 'Conteo de Inventario',
    titlePlural: 'Conteos de Inventario',
    icon: ClipboardCheck,
    iconName: 'ClipboardCheck',
    description: 'Conteo físico de existencias',
    shortTemplate: 'CI-{id}',
    listUrl: '/inventory/operations/counts',
  },
  'treasury.unbilledcharge': {
    label: 'treasury.unbilledcharge',
    title: 'Cargo No Facturado',
    titlePlural: 'Cargos No Facturados',
    icon: CreditCard,
    iconName: 'CreditCard',
    description: 'Cargo pendiente de facturación en tarjeta',
    shortTemplate: 'CHG-{id}',
    listUrl: '/treasury/bank-center/cards/unbilled',
  },
  'treasury.cardstatement': {
    label: 'treasury.cardstatement',
    title: 'Estado de Cuenta Tarjeta',
    titlePlural: 'Estados de Cuenta Tarjeta',
    icon: CreditCard,
    iconName: 'CreditCard',
    feminine: true,
    description: 'Resumen de movimientos de tarjeta',
    shortTemplate: 'ECT-{id}',
    listUrl: '/treasury/bank-center/cards/statements',
  },
} satisfies Record<string, EntityMetadata>

/** Every registered entity label (ADR-0087 R8). `label` in entity-view definitions is this union. */
export type EntityLabel = keyof typeof REGISTRY

/** Indexed by any string for legacy callers; use `EntityLabel` where the label is known statically. */
export const ENTITY_REGISTRY: Record<string, EntityMetadata> = REGISTRY

import { getDtePrefix, getDteLabel, getEntityConfig } from './api/entity-prefixes';
import { businessDayOf } from '@/lib/business-date';
export { getDtePrefix, getDteLabel };

function formatTemplateDate(value: string): string {
  const dateStr = businessDayOf(value);
  const matches = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (matches) {
    const [, year, month, day] = matches;
    return `${day}/${month}/${year}`;
  }
  // Not a recognizable ISO date: show the raw value rather than guess a timezone.
  return value;
}

function templateFromData(template: string, data: Record<string, unknown>): string {
  return template.replace(/{([^}]+)}/g, (_match, key: string) => {
    const [path, format] = key.split(':');
    let value: unknown = data;

    for (const part of path.split('.')) {
      if (value !== null && typeof value === 'object') {
        // Las plantillas del backend nombran el método de Django; el serializador entrega `x_display`.
        value = (value as Record<string, unknown>)[part.replace(/^get_(\w+_display)$/, '$1')];
      } else {
        value = undefined;
      }
    }

    if (value === undefined || value === null) return '';

    if (format === 'date') {
      return formatTemplateDate(String(value));
    }

    if (format && format.startsWith('0') && format.endsWith('d')) {
      const length = parseInt(format.slice(1, -1), 10);
      return String(value).padStart(length, '0');
    }

    return String(value);
  });
}

/**
 * Renders a template string using the provided data.
 * Supports dot notation (e.g. {customer.name}) and simple padding (e.g. {id:06d}).
 *
 * Template resolution order:
 *   1. API config (from UniversalRegistry via /api/core/entity-config/)
 *   2. ENTITY_REGISTRY shortTemplate (fallback for frontend-only entities)
 *   3. data.id as last resort
 *
 * Null-safe by design: selectors evaluate their trigger content eagerly, before
 * any value exists, so `data` may be null/undefined. Returns '' in that case.
 */
export function formatEntityDisplay(label: string, data?: object | null): string {
  if (!data || typeof data !== 'object') return '';

  const record = data as Record<string, unknown>

  // 0. Use backend-supplied display_id directly when present (canonical, no zero-padding)
  if (typeof record.display_id === 'string' && record.display_id) return record.display_id;

  // 1. Try API-served template first
  const config = getEntityConfig(label);
  let template = config?.shortTemplate;

  // 2. Fallback to ENTITY_REGISTRY
  if (!template) {
    const entity = ENTITY_REGISTRY[label];
    template = entity?.shortTemplate;
  }

  // 3. Fallback to data.id
  if (!template) return String(record.id ?? '');

  // Domain-specific override for Billing Invoices (Dynamic Prefixes)
  const dteType = record.dte_type
  if (label === 'billing.invoice' && dteType) {
    const prefix = getDtePrefix(String(dteType));
    template = `${prefix}-{number}`;
  }

  // Strip legacy embedded prefix from data.number (e.g. "FACV-1002" → "1002")
  const cleanData = { ...record }
  if (label === 'billing.invoice' && dteType) {
    const rawNumber = String(record.number ?? '')
    const knownPrefixes = ['FACV', 'FACC', 'FAC-EX', 'BOL', 'BE', 'NC', 'ND', 'GUI', 'CPE', 'FACT']
    const allVariants = knownPrefixes.flatMap(p => [p, p.replace(/-/g, '')])

    const matchedPrefix = allVariants.find(p =>
      rawNumber.toUpperCase().startsWith(p.toUpperCase()) && rawNumber.length > p.length
    )

    if (matchedPrefix) {
      cleanData.number = rawNumber.slice(matchedPrefix.length).replace(/^[-]+/, '')
    }

    // Strip leading zeros from purely numeric sequences (e.g. "000005" → "5", "001002" → "1002").
    // display_id from the backend already goes through fmt_seq_num; this handles the raw number field
    // when display_id is absent (e.g. boletas created via SequenceService with padding=6).
    const numStr = String(cleanData.number ?? '')
    if (/^\d+$/.test(numStr)) {
      cleanData.number = numStr.replace(/^0+/, '') || '0'
    }
  }

  // Fallback: If template expects {number} but only {id} is provided, use id as number
  if (cleanData.number === undefined && cleanData.id !== undefined) {
    cleanData.number = cleanData.id;
  }

  const result = templateFromData(template, cleanData);
  // Never return an orphan prefix like "DES-" or "DEV-" if interpolation was empty
  if (result.endsWith('-')) {
    return cleanData.id != null ? `${result.replace(/-+$/, '')}-${cleanData.id}` : '';
  }
  return result;
}

export function getEntityMetadata(label: string): EntityMetadata | undefined {
  return ENTITY_REGISTRY[label];
}

/**
 * Renders subtitleTemplate from entity metadata, or falls back to description / empty string.
 *
 * Template resolution order:
 *   1. API config subtitleTemplate (from UniversalRegistry)
 *   2. ENTITY_REGISTRY subtitleTemplate
 *   3. entity.description
 */
export function renderEntitySubtitle(label: string, data?: Record<string, unknown> | null): string | undefined {
  // 1. Try API-served template first
  const config = getEntityConfig(label);
  let subtitleTemplate = config?.subtitleTemplate;

  // 2. Fallback to ENTITY_REGISTRY
  if (!subtitleTemplate) {
    const entity = ENTITY_REGISTRY[label];
    subtitleTemplate = entity?.subtitleTemplate;
  }

  if (data && subtitleTemplate) {
    return templateFromData(subtitleTemplate, data);
  }

  const entity = ENTITY_REGISTRY[label];
  return entity?.description;
}

/**
 * Renders subtitleSuffixTemplate from entity metadata.
 * Returns undefined if no template or no data.
 */
export function renderEntitySubtitleSuffix(label: string, data?: Record<string, unknown> | null): string | undefined {
  const config = getEntityConfig(label);
  let template = config?.subtitleSuffixTemplate;
  if (!template) {
    const entity = ENTITY_REGISTRY[label];
    template = entity?.subtitleSuffixTemplate;
  }
  if (data && template) {
    return templateFromData(template, data);
  }
  return undefined;
}

/**
 * Structured subtitle item — used by AutoEntityCard subtitle rendering
 * and by useDrawerIdentity for drawer subtitles (same source of truth).
 */
export type SubtitleItem =
  | { kind: 'text'; content: ReactNode }
  | { kind: 'date'; value: string | Date }
  | { kind: 'currency'; value: number; currency?: string }
  | { kind: 'status'; label: string; status: string }
  | { kind: 'chip'; content: string; intent?: string }
  | { kind: 'node'; content: ReactNode }
  | { kind: 'separator' }

export function getEntityIcon(label: string) {
  return ENTITY_REGISTRY[label]?.icon || Package;
}

export function getEntityIconName(label: string): string {
  return ENTITY_REGISTRY[label]?.iconName ?? 'Package';
}

/** Nombre legible de un documento (contraparte o nombre propio) para acompañar a su código; `undefined` si la fila no lo trae. */
export function getEntityName(label: string, data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const name = getPartnerName(label, data as Record<string, unknown>).trim();
  return name && name !== '---' && name !== '[object Object]' ? name : undefined;
}

export function getPartnerName(label: string, data: Record<string, unknown>): string {
  const entity = ENTITY_REGISTRY[label];
  if (!entity?.partnerField) return String(data.partner_name ?? data.name ?? '---');
  
  if (typeof entity.partnerField === 'function') {
    return entity.partnerField(data);
  }
  
  return String(data[entity.partnerField] ?? '---');
}





