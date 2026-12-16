"""ADR-0226 — adjuntar una referencia viva a otra entidad en un comentario."""

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.db import IntegrityError, transaction
from rest_framework.test import APIClient

from contacts.models import Contact
from core.models import Attachment

User = get_user_model()
URL = "/api/workflow/comments/"


def _user(username, *perms):
    user = User.objects.create_user(username=username, password="x")
    for perm in perms:
        app_label, codename = perm.split(".")
        user.user_permissions.add(
            Permission.objects.get(content_type__app_label=app_label, codename=codename)
        )
    return User.objects.get(pk=user.pk)


def _client(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


@pytest.fixture
def host(db):
    """Entidad comentada."""
    return Contact.objects.create(name="Cliente Anfitrión", tax_id="76111111-1")


@pytest.fixture
def other(db):
    """Entidad que se adjunta como referencia."""
    return Contact.objects.create(name="Proveedor Referido", tax_id="76222222-2")


@pytest.fixture
def alice(db):
    return _user("alice", "contacts.view_contact")


def _post(client, host, refs, text="ver este contacto"):
    return client.post(
        URL,
        {"target": f"contacts.contact:{host.pk}", "text": text, "entity_refs": refs},
        format="json",
    )


@pytest.mark.django_db(transaction=True)
class TestEntityReferenceAttachments:
    def test_attaches_live_reference(self, alice, host, other):
        resp = _post(_client(alice), host, [f"contacts.contact:{other.pk}"])
        assert resp.status_code == 201, resp.content
        [attachment] = resp.json()["attachments"]
        assert attachment["kind"] == "ENTITY"
        assert attachment["target"] == {"label": "contacts.contact", "id": other.pk}
        assert attachment["name"]
        stored = Attachment.objects.get(pk=attachment["id"])
        assert stored.kind == Attachment.Kind.ENTITY and not stored.file

    def test_reference_only_comment_allowed(self, alice, host, other):
        resp = _post(_client(alice), host, [f"contacts.contact:{other.pk}"], text="")
        assert resp.status_code == 201
        assert resp.json()["text"] == ""

    @pytest.mark.parametrize(
        "raw", ["contacts.contact", "contacts.contact:abc", "sin_punto:3", "nada.nada:3"]
    )
    def test_rejects_malformed_or_unknown(self, alice, host, raw):
        resp = _post(_client(alice), host, [raw])
        assert resp.status_code == 400
        assert not Attachment.objects.exists()

    def test_rejects_missing_entity(self, alice, host):
        assert _post(_client(alice), host, ["contacts.contact:999999"]).status_code == 400

    def test_requires_permission_on_the_referenced_entity(self, host):
        from inventory.models import Warehouse

        warehouse = Warehouse.objects.create(name="Bodega", code="B1")
        user = _user("carol", "contacts.view_contact")  # puede comentar el contacto, no ve bodegas
        resp = _post(_client(user), host, [f"inventory.warehouse:{warehouse.pk}"])
        assert resp.status_code == 403
        assert not Attachment.objects.exists()
        allowed = _user("dave", "contacts.view_contact", "inventory.view_warehouse")
        assert (
            _post(_client(allowed), host, [f"inventory.warehouse:{warehouse.pk}"]).status_code
            == 201
        )

    def test_commented_entity_can_be_referenced(self, alice, host):
        # El dueño del adjunto es el comentario, no la entidad comentada: referenciarla es válido.
        resp = _post(_client(alice), host, [f"contacts.contact:{host.pk}"])
        assert resp.status_code == 201

    def test_rejects_duplicate_in_same_comment(self, alice, host, other):
        ref = f"contacts.contact:{other.pk}"
        resp = _post(_client(alice), host, [ref, ref])
        assert resp.status_code == 400
        assert not Attachment.objects.exists()

    def test_counts_references_against_the_attachment_limit(self, alice, host, other):
        refs = [f"contacts.contact:{other.pk}"] * 6
        assert _post(_client(alice), host, refs).status_code == 400

    def test_entity_attachment_is_not_downloadable(self, alice, host, other):
        resp = _post(_client(alice), host, [f"contacts.contact:{other.pk}"]).json()
        url = f"{URL}{resp['id']}/attachments/{resp['attachments'][0]['id']}/"
        assert _client(alice).get(url).status_code == 404

    def test_list_has_no_n_plus_one(self, alice, host, django_assert_max_num_queries):
        client = _client(alice)
        for i in range(3):
            target = Contact.objects.create(name=f"Ref {i}", tax_id=f"7633333{i}-0")
            _post(client, host, [f"contacts.contact:{target.pk}"])
        client.get(URL, {"target": f"contacts.contact:{host.pk}"})
        with django_assert_max_num_queries(11):
            threads = client.get(URL, {"target": f"contacts.contact:{host.pk}"}).json()
        assert [t["attachments"][0]["kind"] for t in threads] == ["ENTITY"] * 3


@pytest.mark.django_db
class TestAttachmentKindConstraint:
    def _owner(self):
        from django.contrib.contenttypes.models import ContentType

        host = Contact.objects.create(name="Dueño", tax_id="76444444-4")
        return ContentType.objects.get_for_model(Contact), host.pk

    def test_entity_requires_target(self):
        ct, pk = self._owner()
        with pytest.raises(IntegrityError), transaction.atomic():
            Attachment.objects.create(
                kind="ENTITY", content_type=ct, object_id=pk, original_filename="x"
            )

    def test_file_requires_file_and_forbids_target(self):
        ct, pk = self._owner()
        with pytest.raises(IntegrityError), transaction.atomic():
            Attachment.objects.create(
                kind="FILE", content_type=ct, object_id=pk, original_filename="x"
            )
        with pytest.raises(IntegrityError), transaction.atomic():
            Attachment.objects.create(
                kind="FILE",
                content_type=ct,
                object_id=pk,
                original_filename="x",
                file="a.pdf",
                file_size=1,
                target_label="contacts.contact",
                target_id=1,
            )

    def test_valid_entity_row(self):
        ct, pk = self._owner()
        row = Attachment.objects.create(
            kind="ENTITY",
            content_type=ct,
            object_id=pk,
            original_filename="C-1",
            target_label="contacts.contact",
            target_id=7,
        )
        assert row.pk
