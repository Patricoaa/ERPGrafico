import os

# Set environment variables for test execution BEFORE django loads settings
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")

import pytest

from core.tests import ledger_guard

ledger_guard.install()


def pytest_runtest_setup(item):
    marker = item.get_closest_marker(ledger_guard.MARKER)
    if marker and not (marker.args and str(marker.args[0]).strip()):
        pytest.fail(f"{ledger_guard.MARKER} exige un motivo", pytrace=False)
    ledger_guard.current_item = item


@pytest.fixture(autouse=True)
def _test_env(settings):
    """
    Ensure tests use local memory for caches, channels, and celery to avoid
    hanging or failing when Redis/external services are not available in CI/local testing.
    """
    settings.CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
            "LOCATION": "test-cache",
        }
    }
    settings.CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        },
    }
    settings.CELERY_TASK_ALWAYS_EAGER = True
    settings.CELERY_TASK_EAGER_PROPAGATES = True


@pytest.fixture(autouse=True)
def _isolated_media(settings, tmp_path_factory):
    """
    Uploaded files go to a throwaway directory on the local filesystem: never to the
    project's media/ (owned by the container user, and polluted by every run) nor to
    MinIO/S3 when the environment configures it.
    """
    settings.MEDIA_ROOT = str(tmp_path_factory.mktemp("media"))
    settings.STORAGES = {
        **settings.STORAGES,
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    }


@pytest.fixture(autouse=True)
def _clear_cache_between_tests(_test_env):
    """
    La caché locmem sobrevive entre tests mientras la BD se revierte: singletons cacheados
    (p. ej. AccountingSettings.get_solo) quedaban obsoletos y, al guardarse, regeneraban
    códigos de cuentas raíz → UNIQUE accounting_account.code intermitente según el orden.
    """
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()
