class UserServiceExt:
    @staticmethod
    def get_my_profile_data(user):
        from hr.models import Employee, Payroll, PayrollPayment
        from hr.serializers import (
            ContactMiniSerializer,
            EmployeeMovementSerializer,
            EmployeeSerializer,
            PayrollListSerializer,
            PayrollPaymentSerializer,
        )

        from .serializers import UserSerializer

        res = {
            "user": UserSerializer(user).data,
            "contact_detail": None,
            "employee": None,
            "payrolls": [],
            "advances": [],
            "payments": [],
        }
        if user.contact:
            res["contact_detail"] = ContactMiniSerializer(user.contact).data
            emp = (
                Employee.objects.filter(contact=user.contact)
                .select_related("contact", "afp")
                .first()
            )
            if emp:
                res["employee"] = EmployeeSerializer(emp).data
                payrolls = (
                    Payroll.objects.filter(employee=emp, status=Payroll.Status.POSTED)
                    .select_related(
                        "employee", "employee__contact", "journal_entry", "previred_journal_entry"
                    )
                    .prefetch_related(
                        "items",
                        "items__concept",
                        "allocations__movement",
                        "allocations__installment",
                        "payments",
                    )
                    .order_by("-period_year", "-period_month")
                )
                res["payrolls"] = PayrollListSerializer(payrolls, many=True).data
                from hr.selectors import employee_movements_for_list

                movements = employee_movements_for_list().filter(employee=emp)
                res["advances"] = EmployeeMovementSerializer(movements, many=True).data
                payments = (
                    PayrollPayment.objects.filter(payroll__employee=emp)
                    .select_related("payroll", "payroll__employee", "payroll__employee__contact")
                    .order_by("-date")
                )
                res["payments"] = PayrollPaymentSerializer(payments, many=True).data
        return res

    @staticmethod
    def change_password_from_request(request):
        from rest_framework.exceptions import ValidationError

        from .user_services import UserService

        cur = request.data.get("current_password", "")
        new = request.data.get("new_password", "")
        if not cur or not new:
            raise ValidationError("Debe proporcionar la contraseña actual y la nueva contraseña.")
        if not request.user.check_password(cur):
            raise ValidationError("La contraseña actual es incorrecta.")
        if len(new) < 6:
            raise ValidationError("La nueva contraseña debe tener al menos 6 caracteres.")
        UserService.change_password(user=request.user, new_password=new, request=request)
        return {"detail": "Contraseña actualizada exitosamente."}
