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
def test_workorder_pdf_code_uses_scan_code(work_order_factory):
    """El código impreso de la OT es `ERPOT<pk>` (Code 128 o QR), no una URL dependiente del host."""
    from unittest.mock import patch

    import core.scan_codes as scan_codes
    from production.services import WorkOrderPdfService

    wo = work_order_factory()
    with patch.object(scan_codes, "document_code_data_uri", wraps=scan_codes.document_code_data_uri) as image:
        WorkOrderPdfService.generate_pdf(wo)
    assert [c.args[0] for c in image.call_args_list] == [f"ERPOT{wo.pk}"]


@pytest.mark.django_db
def test_workorder_bulk_pdf_code_uses_scan_code(work_order_factory):
    from unittest.mock import patch

    import core.scan_codes as scan_codes
    from production.services import WorkOrderPdfService

    wo = work_order_factory()
    with patch.object(scan_codes, "document_code_data_uri", wraps=scan_codes.document_code_data_uri) as image:
        WorkOrderPdfService.generate_bulk_pdf([wo])
    assert [c.args[0] for c in image.call_args_list] == [f"ERPOT{wo.pk}"]
