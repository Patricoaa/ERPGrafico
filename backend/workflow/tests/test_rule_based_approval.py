"""ADR-0108, enmienda 1: aprueba quien figura en la regla, no quien tiene cierto rol."""

import pytest
from django.contrib.auth.models import Group
from rest_framework.exceptions import PermissionDenied
from rest_framework.test import APIClient

from core.tests.rbac_factories import make_user
from workflow.models import Task, TaskAssignmentRule
from workflow.services import WorkflowService

pytestmark = pytest.mark.django_db

CREDIT = "CREDIT_POS_REQUEST"
URL = "/api/workflow/tasks/can-approve/"


def _client(user):
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def test_without_a_rule_only_the_superuser_approves(django_user_model):
    root = django_user_model.objects.create_superuser(username="root", password="x")
    assert WorkflowService.can_approve(CREDIT, root)
    assert not WorkflowService.can_approve(CREDIT, make_user("cashier"))


def test_group_members_approve_and_the_rest_do_not():
    group = Group.objects.create(name="Aprueban crédito")
    member, outsider = make_user("member"), make_user("outsider")
    member.groups.add(group)
    TaskAssignmentRule.objects.create(task_type=CREDIT, assigned_group=group)

    assert _client(member).get(URL, {"task_type": CREDIT}).json() == {"can_approve": True}
    assert _client(outsider).get(URL, {"task_type": CREDIT}).json() == {"can_approve": False}


def test_assigned_user_takes_precedence_over_the_group():
    group = Group.objects.create(name="Equipo")
    boss, member = make_user("boss"), make_user("member")
    member.groups.add(group)
    TaskAssignmentRule.objects.create(task_type=CREDIT, assigned_user=boss, assigned_group=group)

    assert WorkflowService.can_approve(CREDIT, boss)
    assert not WorkflowService.can_approve(CREDIT, member)


@pytest.mark.parametrize("decision", ["complete", "reject"])
def test_assignee_decides_from_the_inbox_without_extra_permissions(decision):
    assignee = make_user("assignee")
    task = Task.objects.create(
        title="Crédito", task_type=CREDIT, category=Task.Category.APPROVAL, assigned_to=assignee
    )
    response = _client(assignee).post(
        f"/api/workflow/tasks/{task.pk}/{decision}/", {"notes": "ok"}, format="json"
    )
    assert response.status_code == 200


def test_requester_without_assignment_cannot_decide():
    requester = make_user("requester")
    task = Task.objects.create(
        title="Crédito", task_type=CREDIT, category=Task.Category.APPROVAL, created_by=requester
    )
    with pytest.raises(PermissionDenied):
        WorkflowService.ensure_can_decide(task, requester)
    response = _client(requester).post(f"/api/workflow/tasks/{task.pk}/complete/")
    task.refresh_from_db()
    assert response.status_code == 403
    assert task.status == Task.Status.PENDING


def test_unassigned_operational_task_still_needs_the_general_permission():
    task = Task.objects.create(title="Tarea", task_type="OTHER", category=Task.Category.TASK)
    assert (
        _client(make_user("reader")).post(f"/api/workflow/tasks/{task.pk}/complete/").status_code
        == 403
    )


@pytest.mark.parametrize(
    "permission",
    [
        "workflow.change_taskassignmentrule",
        "workflow.change_approvalpolicy",
        "workflow.change_notificationrule",
    ],
)
def test_editing_approval_rules_needs_manage_not_operate(permission):
    from core.rbac.bundles import expand

    assert permission not in expand(["workflow.operate"])
    assert permission in expand(["workflow.manage"])
