"""Frenos de `setup_demo_data` (#599). Ningún test purga: los pasos de la purga están sustituidos."""

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection

from core.management.commands import setup_demo_data


class _ReachedSeeding(Exception):
    """El comando pasó los frenos y empezó a cargar: aquí se detiene el test."""


@pytest.fixture
def purged(monkeypatch, settings):
    settings.DEBUG = True
    monkeypatch.delenv("ALLOW_PURGE_WITHOUT_CONFIRM", raising=False)
    calls: list[bool] = []
    monkeypatch.setattr(setup_demo_data.Command, "_purge_data", lambda self: calls.append(True))
    monkeypatch.setattr(
        setup_demo_data.demo_purge, "find_files", lambda: [("bucket-x", None, ["a"])]
    )
    monkeypatch.setattr(
        setup_demo_data.Command, "_purge_outside_database", lambda self, found_files: None
    )

    def stop():
        raise _ReachedSeeding

    monkeypatch.setattr(setup_demo_data.AccountingService, "populate_ifrs_coa", stop)
    return calls


def _answer(monkeypatch, reply):
    monkeypatch.setattr("builtins.input", lambda prompt="": reply)


@pytest.mark.django_db
@pytest.mark.parametrize("args", [(), ("--purge",)])
def test_refuses_outside_development(purged, settings, args):
    settings.DEBUG = False
    with pytest.raises(CommandError, match="DEBUG"):
        call_command("setup_demo_data", *args)
    assert purged == []


@pytest.mark.django_db
def test_seeding_without_purge_asks_nothing(purged, monkeypatch):
    monkeypatch.setattr("builtins.input", lambda prompt="": pytest.fail("no debe preguntar"))
    with pytest.raises(_ReachedSeeding):
        call_command("setup_demo_data")
    assert purged == []


@pytest.mark.django_db
@pytest.mark.parametrize("reply", ["", "y", "otra_base"])
def test_purge_refuses_a_wrong_name(purged, monkeypatch, reply):
    _answer(monkeypatch, reply)
    with pytest.raises(CommandError, match="no coincide"):
        call_command("setup_demo_data", "--purge")
    assert purged == []


@pytest.mark.django_db
def test_purge_refuses_a_closed_input(purged, monkeypatch):
    def closed(prompt=""):
        raise EOFError

    monkeypatch.setattr("builtins.input", closed)
    with pytest.raises(CommandError, match="terminal"):
        call_command("setup_demo_data", "--purge")
    assert purged == []


@pytest.mark.django_db
def test_purge_proceeds_with_the_database_name(purged, monkeypatch):
    _answer(monkeypatch, str(connection.settings_dict["NAME"]))
    with pytest.raises(_ReachedSeeding):
        call_command("setup_demo_data", "--purge")
    assert purged == [True]


@pytest.mark.django_db
def test_no_input_needs_the_environment_variable(purged):
    with pytest.raises(CommandError, match="ALLOW_PURGE_WITHOUT_CONFIRM"):
        call_command("setup_demo_data", "--purge", "--no-input")
    assert purged == []


@pytest.mark.django_db
def test_no_input_with_the_variable_purges(purged, monkeypatch):
    monkeypatch.setenv("ALLOW_PURGE_WITHOUT_CONFIRM", "1")
    with pytest.raises(_ReachedSeeding):
        call_command("setup_demo_data", "--purge", "--no-input")
    assert purged == [True]


@pytest.mark.django_db
def test_purge_shows_the_files_before_asking(purged, monkeypatch, capsys):
    def ask(prompt=""):
        assert "Archivos a borrar en bucket-x: 1" in capsys.readouterr().out
        return ""

    monkeypatch.setattr("builtins.input", ask)
    with pytest.raises(CommandError, match="no coincide"):
        call_command("setup_demo_data", "--purge")
