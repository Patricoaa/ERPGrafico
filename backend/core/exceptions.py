from typing import Any, Dict, Optional

from django.utils import timezone


class ERPGraficoError(Exception):
    """Base exception for all ERPGrafico errors."""

    def __init__(
        self,
        message: str,
        code: str = "INTERNAL_ERROR",
        details: Optional[Dict[str, Any]] = None,
        status_code: int = 500,
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.details = details or {}
        self.status_code = status_code
        self.timestamp = timezone.now()


class DomainError(ERPGraficoError):
    """Raised when a business rule is violated."""

    def __init__(
        self, message: str, code: str = "DOMAIN_ERROR", details: Optional[Dict[str, Any]] = None
    ):
        super().__init__(message, code, details, status_code=422)


class ValidationError(DomainError):
    """Raised when data validation fails."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None):
        super().__init__(message, code="VALIDATION_ERROR", details=details)
