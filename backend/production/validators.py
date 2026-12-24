from rest_framework import serializers

from inventory.sellable import template_reason


class ProductionValidator:
    @staticmethod
    def validate_initial_material(data):
        from contacts.models import Contact
        from inventory.models import Product, UoM

        try:
            component = Product.objects.get(pk=data["component_id"])
        except Product.DoesNotExist as err:
            raise serializers.ValidationError({"component_id": "El componente no existe."}) from err
        if reason := template_reason(component):
            raise serializers.ValidationError({"component_id": reason})

        if data.get("is_outsourced") and not data.get("supplier_id"):
            raise serializers.ValidationError("Material tercerizado requiere supplier_id.")

        if data.get("supplier_id"):
            try:
                Contact.objects.get(pk=data["supplier_id"])
            except Contact.DoesNotExist as err:
                raise serializers.ValidationError(
                    {"supplier_id": "El proveedor no existe."}
                ) from err

        if data.get("uom_id"):
            try:
                UoM.objects.get(pk=data["uom_id"])
            except UoM.DoesNotExist as err:
                raise serializers.ValidationError(
                    {"uom_id": "La unidad de medida no existe."}
                ) from err
        return data

    @staticmethod
    def validate_bom_line(data):
        from inventory.services import UoMService

        component = data.get("component")
        uom = data.get("uom")
        is_outsourced = data.get("is_outsourced", False)

        if component and (reason := template_reason(component)):
            raise serializers.ValidationError({"component": reason})
        if component and not component.uom:
            raise serializers.ValidationError(
                f"El componente '{component.name}' debe tener UoM base."
            )

        if is_outsourced:
            if component and component.product_type != "SERVICE":
                raise serializers.ValidationError(
                    {"component": "Líneas tercerizadas solo permiten productos Servicio."}
                )
            if not data.get("supplier"):
                raise serializers.ValidationError(
                    {"supplier": "Seleccione proveedor para servicio tercerizado."}
                )
            if not data.get("unit_price") or float(data.get("unit_price")) <= 0:
                raise serializers.ValidationError({"unit_price": "Precio debe ser mayor a 0."})

        if component and uom and not is_outsourced:
            if not UoMService.validate_uom_compatibility(component.uom, uom):
                raise serializers.ValidationError(
                    {"uom": "Unidad no compatible con la categoría del componente."}
                )
        ProductionValidator._validate_substitutes(data, component, uom, is_outsourced)
        return data

    @staticmethod
    def _validate_substitutes(data, component, uom, is_outsourced):
        """Equivalent materials of one line (ADR-0237): same unit category, none on outsourced."""
        from inventory.services import UoMService

        substitutes = data.get("substitutes") or []
        if not substitutes:
            return
        if is_outsourced:
            raise serializers.ValidationError(
                {"substitutes": "Las líneas tercerizadas no admiten sustitutos."}
            )
        for sub in substitutes:
            sub_component = sub["component"]
            if component and sub_component.pk == component.pk:
                raise serializers.ValidationError(
                    {"substitutes": "Un sustituto no puede ser el mismo componente de la línea."}
                )
            if reason := template_reason(sub_component):
                raise serializers.ValidationError({"substitutes": reason})
            if not sub_component.uom:
                raise serializers.ValidationError(
                    {"substitutes": f"El sustituto '{sub_component.name}' debe tener UoM base."}
                )
            if uom and not UoMService.validate_uom_compatibility(sub_component.uom, uom):
                raise serializers.ValidationError(
                    {
                        "substitutes": f"La unidad de la línea no es compatible con "
                        f"'{sub_component.name}'."
                    }
                )

    @staticmethod
    def validate_bom_components(lines_data):
        """A component appears once in the whole BOM, as primary or substitute (ADR-0237)."""
        seen: set[str] = set()
        for line in lines_data:
            ids = [line.get("component")] + [
                s.get("component") for s in line.get("substitutes") or []
            ]
            for raw in ids:
                key = str(getattr(raw, "pk", raw))
                if key in seen:
                    name = getattr(raw, "name", key)
                    raise serializers.ValidationError(
                        {"lines": f"El componente '{name}' aparece más de una vez en la LdM."}
                    )
                seen.add(key)
