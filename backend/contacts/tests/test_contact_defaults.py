import pytest

from contacts.models import Contact


@pytest.mark.django_db
@pytest.mark.parametrize("flag", ["is_default_customer", "is_default_vendor"])
def test_marking_a_default_contact_unmarks_the_previous_one(flag):
    first = Contact.objects.create(name="C1", tax_id="111-1", **{flag: True})
    second = Contact.objects.create(name="C2", tax_id="222-2", **{flag: True})

    first.refresh_from_db()
    second.refresh_from_db()
    assert (getattr(first, flag), getattr(second, flag)) == (False, True)
