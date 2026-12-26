"""Recargar la página durante un pago no deja a la persona fuera de su propio borrador (P2-21)."""

from datetime import timedelta

import pytest
from django.utils import timezone

from core.models import User
from sales.draft_cart_service import DraftCartService
from sales.models import DraftCart
from treasury.models import POSSession, POSTerminal, TreasuryAccount


@pytest.mark.django_db
class TestOwnDraftLock:
    def setup_method(self):
        self.user = User.objects.create_user(username="cajera", password="pass")
        self.other = User.objects.create_user(username="otra", password="pass")
        account = TreasuryAccount.objects.create(name="Caja Lock Test", code="1.1.91")
        terminal = POSTerminal.objects.create(
            name="Terminal Lock", default_treasury_account=account
        )
        self.session = POSSession.objects.create(
            terminal=terminal, treasury_account=account, user=self.user, opening_balance=0
        )

    def _draft(self, **kwargs) -> DraftCart:
        return DraftCart.objects.create(
            pos_session=self.session,
            created_by=self.user,
            items=[],
            session_local_id=1,
            **kwargs,
        )

    def _acquire(self, draft, user, key):
        return DraftCartService.acquire_lock(draft.id, self.session.id, user, key)

    def test_same_user_new_tab_takes_its_own_lock_back(self):
        draft = self._draft(
            locked_by=self.user, locked_at=timezone.now(), lock_session_key="tab-old"
        )

        result = self._acquire(draft, self.user, "tab-new")

        assert result["acquired"] is True
        draft.refresh_from_db()
        assert draft.lock_session_key == "tab-new"

    def test_previous_tab_loses_its_heartbeat(self):
        draft = self._draft(
            locked_by=self.user, locked_at=timezone.now(), lock_session_key="tab-old"
        )
        self._acquire(draft, self.user, "tab-new")

        draft.refresh_from_db()
        assert draft.lock_session_key != "tab-old"

    def test_another_user_is_still_blocked_by_a_live_lock(self):
        draft = self._draft(locked_by=self.user, locked_at=timezone.now(), lock_session_key="tab-a")

        result = self._acquire(draft, self.other, "tab-b")

        assert result["acquired"] is False
        assert result["locked_by_name"]

    def test_another_user_gets_an_expired_lock(self):
        old = timezone.now() - timedelta(hours=1)
        draft = self._draft(locked_by=self.user, locked_at=old, lock_session_key="tab-a")

        assert self._acquire(draft, self.other, "tab-b")["acquired"] is True
