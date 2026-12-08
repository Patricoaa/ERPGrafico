"""Endpoints del modelo documental común (ADR-0080, contrato document-relations.md). Solo lectura."""

from django.http import HttpResponse
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response

from core.documents import DocumentRelationService, DocumentTypeRegistry, ref_for
from core.documents.output import PrintableParamsError, PrintableRegistry, render_document_pdf
from core.documents.relations import WINDOWS


def _denied(label: str, user, permissions: tuple[str, ...] | None = None) -> Response | None:
    """403/404 de un documento. Sin `permissions` exige el permiso de lectura del tipo."""
    if DocumentTypeRegistry.model_for(label) is None:
        return Response({"detail": f"Tipo documental desconocido: {label}"}, status=404)
    required = permissions or (DocumentTypeRegistry.view_permission(label),)
    if not any(user.has_perm(perm) for perm in required):
        return Response({"detail": "Sin permiso para ver este documento."}, status=403)
    return None


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def document_ref(request: Request, label: str, pk: int) -> Response:
    if denied := _denied(label, request.user):
        return denied
    ref = ref_for(label, pk, request.user)
    return Response(ref, status=200 if ref["exists"] else 404)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def document_relations(request: Request, label: str, pk: int) -> Response:
    if denied := _denied(label, request.user):
        return denied
    window = request.query_params.get("window", "all")
    if window not in WINDOWS:
        return Response({"detail": f"window inválido: {window}"}, status=400)
    result = DocumentRelationService.relations(
        label, pk, request.user,
        semantic=request.query_params.get("semantic"), direction=request.query_params.get("direction"),
        window=window,
    )
    if result is None:
        return Response({"detail": "Documento no encontrado."}, status=404)
    return Response(result)


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def document_pdf(request: Request, label: str, pk: int) -> HttpResponse | Response:
    """PDF del documento (ADR-0169 §7). `?download=1` lo entrega como adjunto en vez de en línea."""
    allowed = DocumentTypeRegistry.output_permissions(label) if DocumentTypeRegistry.model_for(label) else None
    if denied := _denied(label, request.user, allowed):
        return denied
    if PrintableRegistry.get(label) is None:
        return Response({"detail": f"El tipo {label} no es imprimible."}, status=404)
    try:
        rendered = render_document_pdf(label, pk, request.user, request.query_params)
    except PrintableParamsError as error:
        return Response({"detail": str(error)}, status=400)
    if rendered is None:
        return Response({"detail": "Documento no encontrado."}, status=404)
    disposition = "attachment" if request.query_params.get("download") == "1" else "inline"
    response = HttpResponse(rendered.content, content_type="application/pdf")
    response["Content-Disposition"] = f'{disposition}; filename="{rendered.filename}"'
    return response
