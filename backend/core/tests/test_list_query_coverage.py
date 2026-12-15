"""
G43 — cada listado declara su prueba de consultas (ADR-0190).

Una vista con listado está en ``COVERED`` (apunta a un test ``ci_gate`` que compara el número de
consultas de ese listado con 1 fila y con N), en ``PENDING``, que solo se achica, o en ``EXEMPT`` si es
una configuración de una sola fila. Un listado nuevo no entra a ``PENDING``: se escribe su prueba
(zero-n-plus-one-policy.md, regla 5).

Un máximo absoluto de consultas o un test de ``groups/`` / ``facets/`` no cubren el listado.
Las acciones propias (``@action(detail=False)``) solo las mira ``test_list_query_sweep.py``. El tope de
pendientes no impide cambiar un pendiente por otro en la misma PR: eso lo ve la revisión.
"""

from pathlib import Path

import pytest
from django.conf import settings
from django.urls import resolve

from core.tests.test_rbac_action_coverage import _viewset_classes

pytestmark = pytest.mark.ci_gate

BACKEND = Path(settings.BASE_DIR)

# vista → (test, URL del listado)
COVERED: dict[str, tuple[str, str]] = {
    "treasury.views.ReconciliationSettingsViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/treasury/reconciliation-settings/",
    ),
    "treasury.views.TreasuryDashboardViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/treasury/dashboard/",
    ),
    "accounting.rcv_views.RCVApiKeyViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/accounting/rcv-api-keys/",
    ),
    "accounting.rcv_views.RCVImportViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/accounting/rcv-imports/",
    ),
    "accounting.views.AccountViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/accounting/accounts/",
    ),
    "accounting.views.BudgetViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/accounting/budgets/",
    ),
    "accounting.views.BudgetItemViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/accounting/budget-items/",
    ),
    "accounting.views.FiscalYearViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/accounting/fiscal-years/",
    ),
    "contacts.profit_distribution_views.ProfitDistributionResolutionViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/contacts/profit-distributions/",
    ),
    "core.views.GroupViewSet": ("core/tests/test_master_list_queries.py", "/api/core/groups/"),
    "hr.views.AFPViewSet": ("core/tests/test_master_list_queries.py", "/api/hr/afps/"),
    "hr.views.EmployeeViewSet": ("core/tests/test_master_list_queries.py", "/api/hr/employees/"),
    "hr.views.AbsenceViewSet": ("core/tests/test_master_list_queries.py", "/api/hr/absences/"),
    "hr.views.EmployeeMovementViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/hr/employee-movements/",
    ),
    "hr.views.PayrollConceptViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/hr/concepts/",
    ),
    "hr.views.PayrollViewSet": ("core/tests/test_master_list_queries.py", "/api/hr/payrolls/"),
    "hr.views.PayrollItemViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/hr/payrolls/1/items/",
    ),
    "hr.views.PayrollPaymentViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/hr/payroll-payments/",
    ),
    "inventory.subscription_views.SubscriptionViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/inventory/subscriptions/",
    ),
    "inventory.views.CategoryViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/inventory/categories/",
    ),
    "inventory.views.PricingRuleViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/inventory/pricing-rules/",
    ),
    "inventory.views.ProductAttributeViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/inventory/attributes/",
    ),
    "inventory.views.StockMoveViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/inventory/moves/",
    ),
    "inventory.views.UoMCategoryViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/inventory/uom-categories/",
    ),
    "inventory.views.WarehouseViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/inventory/warehouses/",
    ),
    "sales.draft_cart_views.DraftCartViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/sales/pos-drafts/",
    ),
    "tax.fiscal_match.views.FiscalMatchViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/tax/fiscal-matches/",
    ),
    "tax.views.AccountingPeriodViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/tax/accounting-periods/",
    ),
    "tax.views.F29DeclarationViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/tax/declarations/",
    ),
    "tax.views.F29PaymentViewSet": ("core/tests/test_master_list_queries.py", "/api/tax/payments/"),
    "treasury.views.BankViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/treasury/banks/",
    ),
    "treasury.views.PaymentTerminalProviderViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/treasury/terminal-providers/",
    ),
    "treasury.views.PaymentTerminalDeviceViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/treasury/terminal-devices/",
    ),
    "treasury.views.TerminalSyncRunViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/treasury/terminal-sync-runs/",
    ),
    "workflow.comments.views.CommentViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/workflow/comments/",
    ),
    "workflow.views.ApprovalPolicyViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/workflow/approval-policies/",
    ),
    "workflow.views.TaskAssignmentRuleViewSet": (
        "core/tests/test_master_list_queries.py",
        "/api/workflow/assignment-rules/",
    ),
    "treasury.views.BankLoanViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/treasury/loans/",
    ),
    "treasury.views.LoanInstallmentViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/treasury/loan-installments/",
    ),
    "treasury.views.CreditCardStatementViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/treasury/card-statements/",
    ),
    "treasury.views.TerminalBatchViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/treasury/terminal-batches/",
    ),
    "inventory.views.InventoryCountViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/inventory/counts/",
    ),
    "sales.views.SaleReturnViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/sales/returns/",
    ),
    "purchasing.views.PurchaseReceiptViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/purchasing/receipts/",
    ),
    "purchasing.views.PurchaseReturnViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/purchasing/returns/",
    ),
    "purchasing.views.PurchaseFulfillmentViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/purchasing/fulfillment/",
    ),
    "billing.note_views.NoteWorkflowViewSet": (
        "core/tests/test_document_list_queries.py",
        "/api/billing/note-workflows/",
    ),
    "billing.views.InvoiceViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/billing/invoices/",
    ),
    "treasury.views.TreasuryMovementViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/treasury/movements/",
    ),
    "sales.views.SaleDeliveryViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/sales/deliveries/",
    ),
    "treasury.views.BankStatementViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/treasury/statements/",
    ),
    "treasury.views.BankStatementLineViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/treasury/statement-lines/",
    ),
    "treasury.views.CheckViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/treasury/checks/",
    ),
    "treasury.views.TerminalSaleViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/treasury/terminal-sales/",
    ),
    "treasury.views.TerminalSettlementViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/treasury/terminal-settlements/",
    ),
    "treasury.views.TerminalSettlementAdjustmentViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/treasury/terminal-settlement-adjustments/",
    ),
    "accounting.rcv_views.RCVDocumentViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/accounting/rcv-documents/",
    ),
    "workflow.views.NotificationViewSet": (
        "core/tests/test_operation_list_queries.py",
        "/api/workflow/notifications/",
    ),
    "core.views.UserViewSet": ("core/tests/test_catalog_list_queries.py", "/api/core/users/"),
    "hr.views.EmployeeConceptAmountViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/hr/employee-concept-amounts/",
    ),
    "inventory.views.ProductAttributeValueViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/inventory/attribute-values/",
    ),
    "inventory.views.UoMViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/inventory/uoms/",
    ),
    "workflow.views.NotificationRuleViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/workflow/notification-rules/",
    ),
    "inventory.views.InventoryDocumentViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/inventory/documents/",
    ),
    "tax.views.TaxPeriodViewSet": ("core/tests/test_catalog_list_queries.py", "/api/tax/periods/"),
    "production.views.BillOfMaterialsViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/production/boms/",
    ),
    "production.views.WorkOrderViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/production/orders/",
    ),
    "treasury.views.PaymentMethodViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/treasury/payment-methods/",
    ),
    "treasury.views.POSTerminalViewSet": (
        "core/tests/test_catalog_list_queries.py",
        "/api/treasury/pos-terminals/",
    ),
    "accounting.views.JournalEntryViewSet": (
        "accounting/tests/test_journal_entry_list_queries.py",
        "/api/accounting/entries/",
    ),
    "contacts.views.ContactViewSet": (
        "contacts/tests/test_contact_list_queries.py",
        "/api/contacts/",
    ),
    "treasury.views.CreditLineViewSet": (
        "treasury/tests/test_treasury_account_list_queries.py",
        "/api/treasury/credit-lines/",
    ),
    "treasury.views.TreasuryAccountViewSet": (
        "treasury/tests/test_treasury_account_list_queries.py",
        "/api/treasury/accounts/",
    ),
    "core.views.ActionLogViewSet": ("core/tests/test_audit_queries.py", "/api/core/action-logs/"),
    "inventory.views.ProductViewSet": (
        "inventory/tests/test_product_list_joins.py",
        "/api/inventory/products/",
    ),
    "purchasing.views.PurchaseOrderViewSet": (
        "purchasing/tests/test_order_list_queries.py",
        "/api/purchasing/orders/",
    ),
    "sales.views.SaleFulfillmentViewSet": (
        "sales/tests/test_fulfillment_list.py",
        "/api/sales/fulfillment/",
    ),
    "sales.views.SaleOrderViewSet": (
        "sales/tests/test_order_list_queries.py",
        "/api/sales/orders/",
    ),
    "workflow.views.TaskViewSet": (
        "workflow/tests/test_task_list_queries.py",
        "/api/workflow/tasks/",
    ),
    "treasury.views.POSSessionViewSet": (
        "treasury/tests/test_pos_session_list_queries.py",
        "/api/treasury/pos-sessions/",
    ),
}

# Configuraciones de una sola fila: comparar 1 contra N no aplica.
EXEMPT: frozenset[str] = frozenset(
    {
        "accounting.views.AccountingSettingsViewSet",
        "core.views.CompanySettingsViewSet",
        "sales.views.SalesSettingsViewSet",
        "workflow.views.WorkflowSettingsViewSet",
    }
)
PENDING: frozenset[str] = frozenset()
MAX_PENDING = 0


def _list_views() -> set[str]:
    return {
        f"{cls.__module__}.{cls.__name__}"
        for cls in _viewset_classes()
        if hasattr(cls, "list") and hasattr(cls, "get_extra_actions")
    }


def test_every_list_view_is_covered_or_pending():
    declared = COVERED.keys() | PENDING | EXEMPT
    missing = _list_views() - declared
    assert not missing, (
        "Escribe la prueba de 1 contra N filas y anótala en COVERED:\n  "
        + "\n  ".join(sorted(missing))
    )
    stale = declared - _list_views()
    assert not stale, "Quita estas entradas, ya no son listados:\n  " + "\n  ".join(sorted(stale))
    assert not COVERED.keys() & PENDING
    assert not EXEMPT & (COVERED.keys() | PENDING)


def test_only_settings_are_exempt():
    assert all(view.endswith("SettingsViewSet") for view in EXEMPT), (
        "EXEMPT es solo para configuraciones de una fila."
    )


def test_pending_only_shrinks():
    assert len(PENDING) == MAX_PENDING, (
        "PENDING solo se achica: ajusta MAX_PENDING únicamente a la baja."
    )


def _covers(view: str, url: str, source: str) -> bool:
    """The URL is that view's list, and the file is a ci_gate query test that requests it."""
    cls = getattr(resolve(url).func, "cls", None)
    return (
        cls is not None
        and f"{cls.__module__}.{cls.__name__}" == view
        and "pytest.mark.ci_gate" in source
        and "CaptureQueriesContext" in source
        and f'"{url}' in source
    )


def test_covered_check_rejects_a_borrowed_test():
    source = (BACKEND / "sales/tests/test_order_list_queries.py").read_text()
    assert _covers("sales.views.SaleOrderViewSet", "/api/sales/orders/", source)
    assert not _covers("sales.views.SaleDeliveryViewSet", "/api/sales/orders/", source)
    assert not _covers("sales.views.SaleDeliveryViewSet", "/api/sales/deliveries/", source)


def test_covered_points_to_a_test_of_that_list():
    for view, (path, url) in COVERED.items():
        assert _covers(view, url, (BACKEND / path).read_text()), f"{view} → {path} ({url})"
