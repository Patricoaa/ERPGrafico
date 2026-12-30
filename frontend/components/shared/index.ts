// ─────────────────────────────────────────────────────────
// Shared Components — Barrel Export
// ─────────────────────────────────────────────────────────
// This is the public API for all shared components.
// Features MUST import from '@/components/shared' (this file),
// not from individual component files.
// ─────────────────────────────────────────────────────────

// Entity actions & fields — must be exported FIRST so feature modules
// that import the barrel at eval time (e.g. *Actions) find these defined.
export * from './entity-actions';

// Charts
export * from './charts';

// Search
export * from './UniversalSearch';

// Modals & Sheets
export * from './ActionConfirmModal';
export * from './BaseModal';
export * from './EmbeddedSurfaceContext';
export * from './UnsavedChangesDialog';
export * from './Drawer';
export * from './PanelHeader';
export * from './CollapsibleSheet';
export * from './SheetCloseButton';

export * from './GenericWizard';

// Buttons & Actions
export * from './ActionFoldButton';
export * from './ToolbarCreateButton';
export * from './ActionButtons'
export * from './StepHeader';
export * from './SummaryPanel';
export * from './QuantityStepper';
export * from './WizardStepsSidebar';
export * from './WizardSummarySidebar';
export * from './CollapsibleSection';
export * from './ActionDock';

// Cards & Containers
export * from './Metric';
export * from './MetricStrip';
export * from './ChartCard';
export * from './ChartSection';
export * from './ChartLegend';
export * from './AnalyticsPanel';
export * from './CardSkeleton';
export * from './SkeletonShell';
export * from './RouteLoading';
export * from './RecordLoading';
export * from './POSSkeletons';
export { Skeleton } from '@/components/ui/skeleton';
export * from './ModuleGrid';

// Data Display
export * from './ColorBar';
export * from './MoneyDisplay';
export * from './QuantityDisplay';
export * from './StatusBadge';
export * from './Chip';
export * from './HubStatus';
export * from './EntityBadge';
export * from './RelatedDocumentsTable';
export * from './DrawerFrame';
export * from './DocumentDrawerShell';
export * from './DocumentLifecycle';
export * from './DocumentActionsMenu';
export * from './DocumentFieldGrid';
export * from './ChartTooltip';
export * from './AutoSaveStatusBadge';


export * from './DataManagement';
export * from './AttachmentList';
export * from './AttachmentField';
export * from './attachment-value';
export * from './DocumentCompletionModal';
export * from './Badge';

// Navigation & Layout
export * from './PageHeader';
export * from './PageContainer';
export * from './PageSectionHeader';
export * from './TabBar';
export * from './FormFooter';
export * from './DrawerLayout';
export * from './RailNav';
export * from './DrawerResizableRail';
export * from './EmptyState';
export * from './SectionHeader';
export * from './Section';
export * from './FormStack';
export * from './FormGrid';

export * from './Separators';
export * from './DensityScope';

// Loading States
export * from './StaleDataBanner';
export * from './SkeletonPresets';

// Animations
export * from './FadeIn';
export * from './fade-in-class';

// Generic Popover with search
export { SearchablePopover } from './SearchablePopover';
export type { SearchablePopoverProps } from './SearchablePopover';

/** Active filter params derived from a search definition, ready to send to the API. */
export type FilterState = Record<string, string>

// Toolbar styles (shared typography & layout tokens)
export { SEG_TEXT, SEG_WRAPPER, SEG_TRIGGER, SEG_ACTIVE, SEG_INACTIVE, SEG_DROPDOWN_ITEM, SEG_MENU_ITEM, SEG_CHECKBOX, SEG_INPUT, TOOLBAR_ICON_BTN, TOOLBAR_MENU_ITEM, TAB_TOOLBAR_TRIGGER } from './search-styles';

// Unified Search (reemplaza SmartSearch + Segmentation + GroupBy)
export { UnifiedSearchBar, bindUnifiedSearch, useUnifiedSearch, AppliedFilters, ResultCountProvider, useResultCount, formatResultCount } from './UnifiedSearchBar';
export type {
  UnifiedSearchConfig,
  UnifiedChip,
  UseUnifiedSearchReturn,
  TextFieldDef,
  ToggleFilterDef,
  DateFilterDef,
  RangeFilterDef,
  GroupByOptionDef,
  DropdownFilterDef,
  SingleSelectFilterDef,
  MultiSelectOption,
} from '@/types/unified-search';

// Filters & Inputs
export * from './DatePicker';
export * from './CommandButton';
export * from './PeriodPicker';
export * from './ReportToolbar';
export * from './SelectableCard';
export * from './ChoiceCard';
export * from './CardSurface';
export * from './Banner';
export * from './WorkbenchPane';
export * from './ApprovalRequestBanner';
export * from './CardRow';
export * from './card-anatomy';
export * from './FolioValidationInput';
export * from './LabeledInput';
export * from './LabeledSelect';
export * from './LabeledContainer';
export * from './LabeledSwitch';
export * from './LabeledCheckbox';
export * from './FormSelectionGroup';
export * from './NotchedButton';
export * from './MultiTagInput';
export * from './MultiSelectTagInput';
export * from './PeriodValidationDateInput';
export * from './SearchBar';
export * from './FormLineItemsTable';
export * from './EntityCard'
export * from './SelectorTrigger'
export type { SelectorTriggerProps } from './SelectorTrigger'
export * from './SelectorItem'
export * from './DteTypeSelector'
export * from './DteEmitLaterSwitch'
export * from './DteFolioFields'
export * from './DteRegistrationPanel'
export type { SelectorItemProps } from './SelectorItem'
// ─── Migrated from components/ui — GOVERNANCE rule 21 compliance ─────────────
// Table system
export * from './emptyStateResolver';
export * from './DataTablePagination';
export * from './DataTableCells';

// Utilities
export * from './DynamicIcon'
export * from './ErrorBoundary'
export * from './ErrorPage'
export * from './CmykRing'
export * from './SelectionRing'
export * from './PrepressPanel'
export * from './Numpad'
export * from './NumpadModal'

export * from './PrintableReceipt'
export * from './DocumentCode'

export * from './ContactSelector'
// Product grid family relocated to `components/selectors/ProductGridPicker`
// (audit T5) — no longer published from the shared barrel.
export * from './manufacturing'
export * from './PersistentPanelContext';
export * from './DebugClockBanner';
export * from './SettingsSaveStatus';
export * from './NextcloudFileLink';
