import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

URL = "/api/core/auth/change-password/"


@pytest.fixture
def user(db):
    return get_user_model().objects.create_user(username="ana", password="anterior1")


@pytest.mark.parametrize(
    ("current", "status", "valid_after"),
    [("anterior1", 200, "nueva123"), ("equivocada", 400, "anterior1")],
)
def test_changing_the_own_password(user, current, status, valid_after):
    client = APIClient()
    client.force_authenticate(user)
    response = client.post(
        URL, {"current_password": current, "new_password": "nueva123"}, format="json"
    )
    assert response.status_code == status, response.content
    user.refresh_from_db()
    assert user.check_password(valid_after)
