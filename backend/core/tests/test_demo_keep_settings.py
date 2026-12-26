"""`setup_demo_data --purge --keep-settings`: qué sobrevive a la purga."""

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from accounting.models import Account, AccountType, RCVApiKey, RCVSettings
from contacts.models import Contact
from core.demo_keep_settings import KeptSettings
from core.management.commands.setup_demo_data import Command
from core.models import CompanySettings, DocumentSettings, NextcloudSettings
from treasury.models import PaymentTerminalProvider

LOGO = "company/logos/logo.png"


def _provider(name="TUU", key=""):
    supplier, _ = Contact.objects.get_or_create(tax_id="76.354.771-K", defaults={"name": "TUU SpA"})
    account, _ = Account.objects.get_or_create(
        code="9.9.99", defaults={"name": "Prueba", "account_type": AccountType.ASSET}
    )
    provider = PaymentTerminalProvider(
        name=name,
        provider_type=PaymentTerminalProvider.ProviderType.TUU,
        supplier=supplier,
        receivable_account=account,
        commission_expense_account=account,
        commission_iva_account=account,
    )
    provider.set_api_key(key)
    provider.save()
    return provider


@pytest.fixture
def configured(db):
    contact = Contact.objects.create(name="Imprenta Real", tax_id="12.345.678-5", phone="123")
    CompanySettings.objects.create(
        name="x", tax_id="x", contact=contact, trade_name="Real", brand_color="#112233", logo=LOGO
    )
    DocumentSettings.objects.create(template="tecnica", footer_text="Pie")
    nextcloud = NextcloudSettings(enabled=True, base_url="https://nube.test", username="erp")
    nextcloud.set_app_password("clave-nube")
    nextcloud.save()
    rcv = RCVSettings(company_rut="1-9")
    rcv.set_sii_password("clave-sii")
    rcv.save()
    for plain in ("simpleapi-1", "simpleapi-2"):
        key = RCVApiKey(label=plain)
        key.set_key(plain)
        key.save()


def _empty():
    PaymentTerminalProvider.objects.all().delete()
    for model in (
        CompanySettings,
        DocumentSettings,
        NextcloudSettings,
        RCVSettings,
        RCVApiKey,
        Contact,
    ):
        model.objects.all().delete()


def test_restores_company_documents_and_integrations(configured):
    kept = KeptSettings.capture()
    _empty()
    kept.restore_settings()
    Command()._initialize_company_settings(keep_company=True)

    company = CompanySettings.objects.get()
    assert (company.name, company.tax_id, company.phone) == ("Imprenta Real", "12.345.678-5", "123")
    assert (company.trade_name, company.brand_color, company.logo.name) == (
        "Real",
        "#112233",
        LOGO,
    )
    assert company.contact == Contact.objects.get()
    assert DocumentSettings.objects.get().footer_text == "Pie"
    assert NextcloudSettings.objects.get().get_app_password() == "clave-nube"
    assert RCVSettings.objects.get().get_sii_password() == "clave-sii"
    assert [key.get_key() for key in RCVApiKey.objects.order_by("pk")] == [
        "simpleapi-1",
        "simpleapi-2",
    ]


@pytest.mark.django_db
def test_nothing_configured_seeds_the_demo_company():
    kept = KeptSettings.capture()
    kept.restore_settings()
    assert kept.company is None
    Command()._initialize_company_settings(keep_company=bool(kept.company))
    assert CompanySettings.objects.get().name == "Mi Empresa ERP"


def test_the_logo_is_not_deleted(configured):
    found = [("bucket", None, [LOGO, "company/logos/viejo.png", "products/a.png"])]
    assert KeptSettings.capture().without_kept_files(found) == [
        ("bucket", None, ["company/logos/viejo.png", "products/a.png"])
    ]


@pytest.mark.django_db
@pytest.mark.parametrize("old_name", ["TUU", "TUU Mostrador"])
def test_terminal_credential_returns_to_the_seeded_provider(old_name):
    _provider(old_name, key="clave-tuu")
    kept = KeptSettings.capture()
    _empty()
    seeded = _provider()
    assert kept.restore_gateways() == []
    seeded.refresh_from_db()
    assert seeded.get_api_key() == "clave-tuu"


@pytest.mark.django_db
def test_reports_a_credential_without_provider():
    _provider("TUU", key="a")
    _provider("TUU Dos", key="b")
    kept = KeptSettings.capture()
    _empty()
    seeded = _provider()
    assert kept.restore_gateways() == ["TUU Dos"]
    seeded.refresh_from_db()
    assert seeded.get_api_key() == "a"


@pytest.mark.django_db
def test_keep_settings_needs_purge(settings):
    settings.DEBUG = True
    with pytest.raises(CommandError, match="--purge"):
        call_command("setup_demo_data", "--keep-settings")
