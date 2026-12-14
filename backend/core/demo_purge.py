"""Lo que `setup_demo_data --purge` borra fuera de la base: archivos, caché y cola de Celery.

Solo desarrollo: el comando exige DEBUG y confirmación antes de llamar a este módulo.
"""

from botocore.exceptions import ClientError
from django.apps import apps
from django.core.cache import cache
from django.core.files.storage import FileSystemStorage, Storage, default_storage
from django.db import models

from config.celery import app as celery_app
from core.models import attachment_upload_path
from core.storages import PrivateMediaStorage, PublicMediaStorage
from core.utils import UploadPath

# Miniaturas que genera django-imagekit (IMAGEKIT_CACHEFILE_DIR por defecto).
IMAGEKIT_FOLDER = "CACHE"


def upload_folders() -> set[str]:
    """Carpetas donde la aplicación guarda archivos, según los `FileField` de los modelos."""
    folders = {IMAGEKIT_FOLDER}
    for model in apps.get_models():
        for field in model._meta.local_fields:
            if not isinstance(field, models.FileField):
                continue
            upload_to = field.upload_to
            if isinstance(upload_to, UploadPath):
                folder = upload_to.folder
            elif upload_to is attachment_upload_path:
                folder = "attachments"
            elif isinstance(upload_to, str) and upload_to:
                folder = upload_to
            else:
                raise ValueError(f"{model._meta.label}.{field.name}: carpeta de subida desconocida")
            folders.add(folder.strip("/"))
    return folders


def storage_label(storage: Storage) -> str:
    """Directorio local o nombre del bucket."""
    if isinstance(storage, FileSystemStorage):
        return str(storage.location)
    return storage.bucket_name


def storages() -> dict[str, Storage]:
    """Almacenamientos de la aplicación, sin repetir: en disco local los tres son el mismo."""
    candidates = (default_storage, PublicMediaStorage(), PrivateMediaStorage())
    return {storage_label(storage): storage for storage in candidates}


def _walk(storage: Storage, folder: str):
    try:
        directories, files = storage.listdir(folder)
    except FileNotFoundError:
        return
    except ClientError as error:
        if error.response.get("Error", {}).get("Code") == "NoSuchBucket":
            return
        raise
    for name in files:
        yield f"{folder}/{name}"
    for name in directories:
        yield from _walk(storage, f"{folder}/{name}")


def find_files() -> list[tuple[str, Storage, list[str]]]:
    """(etiqueta, almacenamiento, rutas) de cada archivo en las carpetas de la aplicación."""
    folders = sorted(upload_folders())
    return [
        (label, storage, [path for folder in folders for path in _walk(storage, folder)])
        for label, storage in storages().items()
    ]


def delete_files(found: list[tuple[str, Storage, list[str]]]) -> int:
    for _label, storage, paths in found:
        for path in paths:
            storage.delete(path)
    return sum(len(paths) for _label, _storage, paths in found)


def purge_task_queue() -> int:
    """Descarta las tareas en espera. No alcanza las que un worker ya reservó."""
    with celery_app.connection_for_write() as connection:
        connection.ensure_connection(max_retries=1, timeout=3)
        return celery_app.control.purge(connection=connection) or 0


def clear_cache() -> None:
    cache.clear()
