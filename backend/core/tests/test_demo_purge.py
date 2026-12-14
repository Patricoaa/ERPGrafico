"""`core.demo_purge`: qué borra fuera de la base. Siempre sobre un directorio temporal."""

import pytest
from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage

from core import demo_purge


@pytest.fixture
def storage(monkeypatch, tmp_path):
    storage = FileSystemStorage(location=str(tmp_path))
    monkeypatch.setattr(demo_purge, "storages", lambda: {str(tmp_path): storage})
    return storage


def test_every_file_field_has_a_known_folder():
    assert demo_purge.upload_folders() >= {
        "CACHE",
        "attachments",
        "bank_statements",
        "company/logos",
        "invoices",
        "products",
        "tax/f29_documents",
    }


def test_deletes_only_the_application_folders(storage):
    inside = [
        "company/logos/logo.png",
        "attachments/saleorder/nested.pdf",
        "bank_statements/cartola.csv",
        "CACHE/images/products/thumb.jpg",
    ]
    for path in [*inside, "ajeno/respaldo.sql"]:
        storage.save(path, ContentFile(b"x"))

    assert demo_purge.delete_files(demo_purge.find_files()) == len(inside)
    assert not any(storage.exists(path) for path in inside)
    assert storage.exists("ajeno/respaldo.sql")


def test_nothing_uploaded_is_not_an_error(storage):
    assert demo_purge.delete_files(demo_purge.find_files()) == 0
