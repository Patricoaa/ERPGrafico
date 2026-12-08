"""
G43 — cada listado declara su prueba de consultas (ADR-0190).

Una vista con listado está en ``COVERED`` (apunta a un test ``ci_gate`` que compara el número de
consultas de ese listado con 1 fila y con N) o en ``PENDING``, que solo se achica. Un listado nuevo
no entra a ``PENDING``: se escribe su prueba (zero-n-plus-one-policy.md, regla 5).

Un máximo absoluto de consultas o un test de ``groups/`` / ``facets/`` no cubren el listado.
"""

from pathlib import Path

import pytest
from django.conf import settings

from core.tests.test_rbac_action_coverage import _viewset_classes

pytestmark = pytest.mark.ci_gate

BACKEND = Path(settings.BASE_DIR)

COVERED: dict[str, str] = {
    "inventory.views.ProductViewSet": "inventory/tests/test_product_list_joins.py",
    "purchasing.views.PurchaseOrderViewSet": "purchasing/tests/test_order_list_queries.py",
    "sales.views.SaleFulfillmentViewSet": "sales/tests/test_fulfillment_list.py",
    "sales.views.SaleOrderViewSet": "sales/tests/test_order_list_queries.py",
    "workflow.views.TaskViewSet": "workflow/tests/test_task_list_queries.py",
}

PENDING: frozenset[str] = frozenset({
    "accounting.rcv_views.RCVApiKeyViewSet",
    "accounting.rcv_views.RCVDocumentViewSet",
    "accounting.rcv_views.RCVImportViewSet",
    "accounting.views.AccountViewSet",
    "accounting.views.AccountingSettingsViewSet",
    "accounting.views.BudgetItemViewSet",
    "accounting.views.BudgetViewSet",
    "accounting.views.FiscalYearViewSet",
    "accounting.views.JournalEntryViewSet",
    "billing.note_views.NoteWorkflowViewSet",
    "billing.views.InvoiceViewSet",
    "contacts.profit_distribution_views.ProfitDistributionResolutionViewSet",
    "contacts.views.ContactViewSet",
    "core.views.ActionLogViewSet",
    "core.views.BackgroundJobViewSet",
    "core.views.CompanySettingsViewSet",
    "core.views.GroupViewSet",
    "core.views.UserViewSet",
    "hr.views.AFPViewSet",
    "hr.views.AbsenceViewSet",
    "hr.views.EmployeeConceptAmountViewSet",
    "hr.views.EmployeeMovementViewSet",
    "hr.views.EmployeeViewSet",
    "hr.views.PayrollConceptViewSet",
    "hr.views.PayrollItemViewSet",
    "hr.views.PayrollPaymentViewSet",
    "hr.views.PayrollViewSet",
    "inventory.subscription_views.SubscriptionViewSet",
    "inventory.views.CategoryViewSet",
    "inventory.views.InventoryCountViewSet",
    "inventory.views.InventoryDocumentViewSet",
    "inventory.views.PricingRuleViewSet",
    "inventory.views.ProductAttributeValueViewSet",
    "inventory.views.ProductAttributeViewSet",
    "inventory.views.StockMoveViewSet",
    "inventory.views.UoMCategoryViewSet",
    "inventory.views.UoMViewSet",
    "inventory.views.WarehouseViewSet",
    "production.views.BillOfMaterialsViewSet",
    "production.views.WorkOrderViewSet",
    "purchasing.views.PurchaseFulfillmentViewSet",
    "purchasing.views.PurchaseReceiptViewSet",
    "purchasing.views.PurchaseReturnViewSet",
    "sales.draft_cart_views.DraftCartViewSet",
    "sales.views.SaleDeliveryViewSet",
    "sales.views.SaleReturnViewSet",
    "sales.views.SalesSettingsViewSet",
    "tax.fiscal_match.views.FiscalMatchViewSet",
    "tax.views.AccountingPeriodViewSet",
    "tax.views.F29DeclarationViewSet",
    "tax.views.F29PaymentViewSet",
    "tax.views.TaxPeriodViewSet",
    "treasury.views.BankLoanViewSet",
    "treasury.views.BankStatementLineViewSet",
    "treasury.views.BankStatementViewSet",
    "treasury.views.BankViewSet",
    "treasury.views.CheckViewSet",
    "treasury.views.CreditCardStatementViewSet",
    "treasury.views.CreditLineViewSet",
    "treasury.views.LoanInstallmentViewSet",
    "treasury.views.POSSessionViewSet",
    "treasury.views.POSTerminalViewSet",
    "treasury.views.PaymentMethodViewSet",
    "treasury.views.PaymentTerminalDeviceViewSet",
    "treasury.views.PaymentTerminalProviderViewSet",
    "treasury.views.ReconciliationSettingsViewSet",
    "treasury.views.TerminalBatchViewSet",
    "treasury.views.TerminalSaleViewSet",
    "treasury.views.TerminalSyncRunViewSet",
    "treasury.views.TreasuryAccountViewSet",
    "treasury.views.TreasuryDashboardViewSet",
    "treasury.views.TreasuryMovementViewSet",
    "workflow.comments.views.CommentViewSet",
    "workflow.views.ApprovalPolicyViewSet",
    "workflow.views.NotificationRuleViewSet",
    "workflow.views.NotificationViewSet",
    "workflow.views.TaskAssignmentRuleViewSet",
    "workflow.views.WorkflowSettingsViewSet",
})

# Solo baja. Al cubrir un listado, muévelo a COVERED y resta uno.
MAX_PENDING = 78


def _list_views() -> set[str]:
    return {
        f"{cls.__module__}.{cls.__name__}"
        for cls in _viewset_classes()
        if hasattr(cls, "list") and hasattr(cls, "get_extra_actions")
    }


def test_every_list_view_is_covered_or_pending():
    declared = COVERED.keys() | PENDING
    missing = _list_views() - declared
    assert not missing, (
        "Escribe la prueba de 1 contra N filas y anótala en COVERED:\n  " + "\n  ".join(sorted(missing))
    )
    stale = declared - _list_views()
    assert not stale, "Quita estas entradas, ya no son listados:\n  " + "\n  ".join(sorted(stale))
    assert not COVERED.keys() & PENDING


def test_pending_only_shrinks():
    assert len(PENDING) == MAX_PENDING, "PENDING solo se achica: ajusta MAX_PENDING únicamente a la baja."


def test_covered_points_to_a_ci_gate_test():
    for view, path in COVERED.items():
        source = (BACKEND / path).read_text()
        assert "ci_gate" in source and "CaptureQueriesContext" in source, f"{view} → {path}"
