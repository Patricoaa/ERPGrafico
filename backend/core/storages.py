import os

from django.conf import settings
from django.core.files.storage import FileSystemStorage
from storages.backends.s3boto3 import S3Boto3Storage

# Base storage selection based on USE_S3 setting
StorageBase = S3Boto3Storage if getattr(settings, "USE_S3", False) else FileSystemStorage


class PublicMediaStorage(StorageBase):
    bucket_name = "erpgrafico-media-public"
    # Fallback to env var if defined (e.g. for prod bucket overrides)
    if os.getenv("AWS_STORAGE_PUBLIC_BUCKET_NAME"):
        bucket_name = os.getenv("AWS_STORAGE_PUBLIC_BUCKET_NAME")

    querystring_auth = False
    file_overwrite = False

    # Dominio público del bucket (R2 → bucket → Settings → Custom Domains), p. ej. media.imprentapyp.com.
    # Solo afecta a ESTE bucket: AWS_S3_CUSTOM_DOMAIN es global y rompería las URLs firmadas del privado.
    # Sin dominio, la URL apunta al endpoint de la API de S3, que no sirve archivos sin firma (HTTP 400).
    if os.getenv("AWS_S3_PUBLIC_CUSTOM_DOMAIN"):
        custom_domain = os.getenv("AWS_S3_PUBLIC_CUSTOM_DOMAIN")


class PrivateMediaStorage(StorageBase):
    bucket_name = "erpgrafico-media-private"
    if os.getenv("AWS_STORAGE_PRIVATE_BUCKET_NAME"):
        bucket_name = os.getenv("AWS_STORAGE_PRIVATE_BUCKET_NAME")

    querystring_auth = True
    file_overwrite = False

    # Signature expires in 30 minutes by default
    querystring_expire = 1800
