import pytest
from rest_framework.test import APIClient


@pytest.mark.django_db
def test_task203_workorder_pdf_generation(work_order_factory):
    """
    TASK-203: Verify that the PDF generation endpoint works and returns a PDF
    using WeasyPrint.
    """
    client = APIClient()

    wo = work_order_factory()

    url = f"/api/production/orders/{wo.pk}/print_pdf/"

    # Needs auth if endpoints are protected, but for testing we can force authenticate
    # Since we don't have a user fixture readily available, we can bypass if auth is disabled in test or create one
    from django.contrib.auth import get_user_model

    User = get_user_model()
    user, _ = User.objects.get_or_create(
        username="testadmin", email="admin@test.com", defaults={"is_superuser": True}
    )
    client.force_authenticate(user=user)

    response = client.get(url)

    assert response.status_code == 200, f"Failed with {response.content}"
    assert response["Content-Type"] == "application/pdf"
    assert (
        "attachment" in response["Content-Disposition"]
        or "inline" in response["Content-Disposition"]
    )
    assert f'filename="OT-{wo.number}.pdf"' in response["Content-Disposition"]

    # Check that it actually generated a PDF (PDF files start with %PDF)
    assert response.content.startswith(b"%PDF-")
    assert len(response.content) > 5000  # Should be > 5KB


@pytest.mark.django_db
def test_workorder_pdf_qr_uses_scan_code(work_order_factory):
    """El QR de la OT lleva el código de escaneo `ERPOT<pk>`, no una URL dependiente del host."""
    from unittest.mock import patch

    import qrcode

    from production.services import WorkOrderPdfService

    wo = work_order_factory()
    with patch.object(qrcode.QRCode, "add_data", autospec=True) as add_data:
        WorkOrderPdfService.generate_pdf(wo)
    assert [c.args[1] for c in add_data.call_args_list] == [f"ERPOT{wo.pk}"]


@pytest.mark.django_db
def test_workorder_bulk_pdf_qr_uses_scan_code(work_order_factory):
    from unittest.mock import patch

    import qrcode

    from production.services import WorkOrderPdfService

    wo = work_order_factory()
    with patch.object(qrcode.QRCode, "add_data", autospec=True) as add_data:
        WorkOrderPdfService.generate_bulk_pdf([wo])
    assert [c.args[1] for c in add_data.call_args_list] == [f"ERPOT{wo.pk}"]
