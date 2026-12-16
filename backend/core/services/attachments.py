"""Adjuntos de una entidad: archivos subidos y referencias vivas a otra entidad (ADR-0226).

Punto de entrada único para crear adjuntos nuevos. Corre dentro de la transacción del servicio que
lo llama (los servicios de dominio ya son ``@transaction.atomic``): si algo falla no queda ningún
adjunto a medias.
"""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass

from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.uploadedfile import UploadedFile
from django.db import models
from rest_framework.exceptions import PermissionDenied, ValidationError

from core.documents import DocumentTypeRegistry, build_ref
from core.documents.refs import get_document
from core.integrations.nextcloud_client import NextcloudClient, NextcloudError, normalize_path
from core.models import Attachment, NextcloudSettings, User
from core.validators import validate_file_extension, validate_file_size

_NAME_LIMIT = 255


@dataclass(frozen=True)
class EntityRef:
    """Entidad referenciada: mismo par `label` + `id` que `DocumentRef` (ADR-0080)."""

    label: str
    id: int


def parse_entity_ref(raw: str) -> EntityRef:
    """Separa ``"sales.saleorder:123"`` en una referencia."""
    label, sep, pk = (raw or "").strip().rpartition(":")
    if not sep or "." not in label or not pk.isdigit():
        raise ValidationError({"entity_refs": f"'{raw}': formato esperado 'app.model:id'."})
    return EntityRef(label=label.lower(), id=int(pk))


@dataclass(frozen=True)
class NextcloudRef:
    """Archivo de Nextcloud elegido en el explorador: ``fileid`` estable + ruta al adjuntar."""

    file_id: int
    path: str


def parse_nextcloud_ref(raw: str) -> NextcloudRef:
    """Separa ``"2150820:/Carpeta/archivo.pdf"`` en una referencia."""
    file_id, sep, path = (raw or "").partition(":")
    if not sep or not file_id.isdigit() or not path.startswith("/"):
        raise ValidationError({"nextcloud_refs": f"'{raw}': formato esperado 'fileid:/ruta'."})
    try:
        return NextcloudRef(file_id=int(file_id), path=normalize_path(path))
    except NextcloudError as exc:
        raise ValidationError({"nextcloud_refs": str(exc)}) from exc


def validate_files(files: Sequence[UploadedFile]) -> None:
    """``Attachment.objects.create`` no ejecuta los validators del FileField: se aplican aquí."""
    for f in files:
        try:
            validate_file_size(f)
            validate_file_extension(f)
        except DjangoValidationError as exc:
            raise ValidationError({"files": f"{f.name}: {' '.join(exc.messages)}"}) from exc


def attach_file(
    owner: models.Model, file: UploadedFile, user: User | None, *, filename: str | None = None
) -> Attachment:
    """Archivo subido. ``filename`` reemplaza el nombre mostrado (p. ej. con una etiqueta)."""
    return Attachment.objects.create(
        kind=Attachment.Kind.FILE,
        content_object=owner,
        file=file,
        original_filename=(filename or file.name)[:_NAME_LIMIT],
        user=user,
        file_size=file.size,
        mime_type=(file.content_type or "")[:100] or None,
    )


def attach_entity(owner: models.Model, ref: EntityRef, user: User) -> Attachment:
    """Adjunta una referencia viva. El usuario debe poder ver la entidad; no se copia nada."""
    if DocumentTypeRegistry.model_for(ref.label) is None:
        raise ValidationError({"entity_refs": f"Entidad '{ref.label}' no reconocida."})
    target = get_document(ref.label, ref.id)
    if target is None:
        raise ValidationError({"entity_refs": f"{ref.label}:{ref.id} no existe."})
    if not user.has_perm(DocumentTypeRegistry.view_permission(ref.label)):
        raise PermissionDenied("No tienes permiso para ver esa entidad.")
    if isinstance(owner, type(target)) and owner.pk == target.pk:
        raise ValidationError({"entity_refs": "Un registro no puede adjuntarse a sí mismo."})
    owner_type = ContentType.objects.get_for_model(owner.__class__)
    if Attachment.objects.filter(
        content_type=owner_type,
        object_id=owner.pk,
        kind=Attachment.Kind.ENTITY,
        target_label=ref.label,
        target_id=ref.id,
    ).exists():
        raise ValidationError({"entity_refs": f"{ref.label}:{ref.id} ya está adjunta."})
    display = build_ref(target, user, ref.label, navigational=True)
    return Attachment.objects.create(
        kind=Attachment.Kind.ENTITY,
        content_object=owner,
        original_filename=(display["display_id"] or f"{display['title']} #{ref.id}")[:_NAME_LIMIT],
        target_label=ref.label,
        target_id=ref.id,
        user=user,
    )


def attach_nextcloud(
    owner: models.Model, ref: NextcloudRef, user: User, client: NextcloudClient
) -> Attachment:
    """Adjunta un archivo de Nextcloud por referencia: se comprueba que existe y que el id coincide.

    No se copia nada. El ``fileid`` sobrevive a renombrar o mover el archivo; la ruta guardada es la
    del momento de adjuntar y solo sirve de respaldo y de etiqueta.
    """
    try:
        remote = client.stat(ref.path)
    except NextcloudError as exc:
        raise ValidationError({"nextcloud_refs": str(exc)}) from exc
    if remote.is_dir or remote.file_id != ref.file_id:
        raise ValidationError({"nextcloud_refs": f"{ref.path}: no es el archivo elegido."})
    owner_type = ContentType.objects.get_for_model(owner.__class__)
    if Attachment.objects.filter(
        content_type=owner_type,
        object_id=owner.pk,
        kind=Attachment.Kind.NEXTCLOUD,
        remote_file_id=ref.file_id,
    ).exists():
        raise ValidationError({"nextcloud_refs": f"{remote.name} ya está adjunto."})
    return Attachment.objects.create(
        kind=Attachment.Kind.NEXTCLOUD,
        content_object=owner,
        original_filename=remote.name[:_NAME_LIMIT],
        remote_file_id=ref.file_id,
        remote_path=ref.path[:1000],
        file_size=remote.size,
        mime_type=(remote.mime_type or "")[:100] or None,
        user=user,
    )


def attach(
    owner: models.Model,
    user: User,
    *,
    files: Sequence[UploadedFile] = (),
    entity_refs: Iterable[EntityRef] = (),
    nextcloud_refs: Sequence[NextcloudRef] = (),
) -> list[Attachment]:
    """Valida y crea los adjuntos de ``owner``: archivos, referencias a entidades y a Nextcloud."""
    validate_files(files)
    client = None
    if nextcloud_refs:
        try:
            client = NextcloudClient.from_settings(NextcloudSettings.get_solo())
        except NextcloudError as exc:
            raise ValidationError({"nextcloud_refs": str(exc)}) from exc
    created = [attach_file(owner, f, user) for f in files]
    created += [attach_entity(owner, ref, user) for ref in entity_refs]
    created += [attach_nextcloud(owner, ref, user, client) for ref in nextcloud_refs]
    return created
