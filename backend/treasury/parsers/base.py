"""
Base Parser for Bank Statements
=================================

Abstract class that defines the interface for all bank statement parsers.
"""

import re
from abc import ABC, abstractmethod
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Any, Dict, List, Optional

from django.utils import timezone


class BaseParser(ABC):
    """
    Clase base abstracta para parsers de cartolas bancarios.

    Todos los parsers específicos deben heredar de esta clase e implementar
    los métodos mark como @abstractmethod.
    """

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        """
        Inicializa el parser con configuración opcional.

        Args:
            config: Diccionario con configuración específica del parser
        """
        self.config = config or {}

    @abstractmethod
    def parse(self, file) -> Dict[str, Any]:
        """
        Parsea el archivo de cartola bancario.

        Args:
            file: Archivo a parsear (Django UploadedFile o file-like object)

        Returns:
            Dict con estructura:
            {
                'statement_date': date,
                'opening_balance': Decimal,
                'closing_balance': Decimal,
                'lines': List[Dict[str, Any]],
                'metadata': Dict[str, Any]
            }

        Raises:
            ValueError: Si el formato no es válido
        """
        pass

    @abstractmethod
    def validate_format(self, file) -> bool:
        """
        Valida que el archivo sea del formato esperado.

        Args:
            file: Archivo a validar

        Returns:
            True si el formato es válido, False en caso contrario
        """
        pass

    def normalize_date(self, value: Any, date_format: str = "%d-%m-%Y") -> Optional[date]:
        """
        Normaliza un valor a objeto date.

        Soporta múltiples formatos:
        - DD-MM-YYYY
        - DD/MM/YYYY
        - YYYY-MM-DD
        - DD.MM.YYYY

        Args:
            value: Valor a normalizar (string, date, datetime)
            date_format: Formato primario a intentar

        Returns:
            Objeto date o None si falla
        """
        if isinstance(value, datetime):
            return value.date()

        if isinstance(value, date):
            return value

        if not value:
            return None

        value_str = str(value).strip()

        # Formatos comunes en Chile. Solo con año: strptime sin año falla desde Python 3.15.
        formats = [
            date_format,
            "%d-%m-%Y",
            "%d/%m/%Y",
            "%Y-%m-%d",
            "%d.%m.%Y",
            "%d-%m-%y",
            "%d/%m/%y",
        ]

        for fmt in formats:
            if "%y" not in fmt.lower():
                continue
            try:
                return datetime.strptime(value_str, fmt).date()
            except (ValueError, TypeError):
                continue

        return self._complete_year(value_str)

    def _complete_year(self, value_str: str) -> Optional[date]:
        """
        Completa el año de una fecha "día/mes": el más reciente que no pase del fin
        del período de la cartola (o de hoy, si no se indicó período).
        """
        match = re.fullmatch(r"(\d{1,2})[-/.](\d{1,2})", value_str)
        if not match:
            return None

        first, second = int(match[1]), int(match[2])
        reference = self.config.get("period_end") or timezone.localdate()

        for day, month in ((first, second), (second, first)):
            for year in (reference.year, reference.year - 1):
                try:
                    candidate = date(year, month, day)
                except ValueError:
                    continue
                if candidate <= reference:
                    return candidate

        return None

    def build_statement(
        self,
        lines: List[Dict[str, Any]],
        opening_balance: Optional[Decimal] = None,
        closing_balance: Optional[Decimal] = None,
    ) -> Dict[str, Any]:
        """
        Ordena las líneas cronológicamente y completa los saldos que el banco no informa
        (línea con ``balance`` en None).
        """
        # Si el archivo viene en orden inverso (más reciente primero), lo invertimos
        if len(lines) > 1 and lines[0]["transaction_date"] > lines[-1]["transaction_date"]:
            lines.reverse()

        if opening_balance is None:
            movements = Decimal("0")
            opening_balance = Decimal("0")
            for line in lines:
                movements += line["credit"] - line["debit"]
                if line["balance"] is not None:
                    opening_balance = line["balance"] - movements
                    break

        running = opening_balance
        for line in lines:
            running += line["credit"] - line["debit"]
            if line["balance"] is None:
                line["balance"] = running
            else:
                running = line["balance"]

        return {
            "statement_date": lines[-1]["transaction_date"] if lines else timezone.localdate(),
            "opening_balance": opening_balance,
            "closing_balance": running if closing_balance is None else closing_balance,
            "lines": lines,
        }

    @staticmethod
    def balance_marker(description: str) -> Optional[str]:
        """Filas que informan un saldo y no son movimientos."""
        return {"SALDO INICIAL": "opening", "SALDO FINAL": "closing"}.get(
            description.strip().upper()
        )

    def normalize_amount(self, value: Any, decimal_separator: str = ",") -> Decimal:
        """
        Normaliza un valor a Decimal.

        Maneja:
        - Separadores de miles (. o ,)
        - Separadores decimales (, o .)
        - Signos de moneda ($)
        - Paréntesis para negativos

        Args:
            value: Valor a normalizar
            decimal_separator: Separador decimal usado (',' o '.')

        Returns:
            Decimal normalizado

        Raises:
            ValueError: Si el valor no puede ser convertido
        """
        if value is None or str(value).lower() in ("nan", "none", ""):
            return Decimal("0")

        if isinstance(value, (Decimal, int, float)):
            try:
                # Check for float('nan') or float('inf')
                if isinstance(value, float):
                    import math

                    if math.isnan(value) or math.isinf(value):
                        return Decimal("0")
                return Decimal(str(value))
            except Exception:
                return Decimal("0")

        value_str = str(value).strip()

        # Detectar si es negativo por paréntesis
        is_negative = value_str.startswith("(") and value_str.endswith(")")
        if is_negative:
            value_str = value_str[1:-1]

        # Remover símbolos de moneda y espacios
        value_str = re.sub(r"[$\s]", "", value_str)

        # Normalizar separadores según convención
        if decimal_separator == ",":
            # Formato europeo: 1.234.567,89
            value_str = value_str.replace(".", "")  # Remover separador de miles
            value_str = value_str.replace(",", ".")  # Cambiar separador decimal
        else:
            # Formato anglosajón: 1,234,567.89
            value_str = value_str.replace(",", "")  # Remover separador de miles

        try:
            amount = Decimal(value_str)
            return -amount if is_negative else amount
        except (InvalidOperation, ValueError) as e:
            raise ValueError(f"No se pudo convertir '{value}' a número: {e}") from e

    def detect_encoding(self, file) -> str:
        """
        Detecta el encoding del archivo.

        Args:
            file: Archivo a analizar

        Returns:
            Nombre del encoding detectado
        """
        try:
            import chardet

            # Leer primeros 10KB para detectar encoding
            file.seek(0)
            raw_data = file.read(10000)
            file.seek(0)

            result = chardet.detect(raw_data)
            return result["encoding"] or "utf-8"
        except ImportError:
            # chardet no instalado, usar utf-8 por defecto
            return "utf-8"
        except Exception:
            return "utf-8"

    def extract_rut(self, text: str) -> Optional[str]:
        """
        Extrae RUT chileno de un texto.

        Args:
            text: Texto donde buscar el RUT

        Returns:
            RUT encontrado o None
        """
        if not text:
            return None

        # Patrón para RUT: XX.XXX.XXX-X o XXXXXXXX-X
        pattern = r"(\d{1,2}\.?\d{3}\.?\d{3}[-]?[0-9kK])"
        match = re.search(pattern, text)

        if match:
            rut = match.group(1)
            # Normalizar formato
            rut = rut.replace(".", "").replace("-", "")
            if len(rut) >= 2:
                return f"{rut[:-1]}-{rut[-1]}"

        return None

    def validate_balance_consistency(self, lines: List[Dict], opening_balance: Decimal) -> bool:
        """
        Valida que los balances sean consistentes.

        Verifica que cada línea tenga:
        balance_anterior + (credit - debit) = balance_nuevo

        Args:
            lines: Lista de líneas del cartola
            opening_balance: Balance de apertura

        Returns:
            True si los balances son consistentes
        """
        current_balance = opening_balance

        for line in lines:
            expected_balance = current_balance + line.get("credit", 0) - line.get("debit", 0)
            actual_balance = line.get("balance", 0)

            # Tolerancia de 0.01 para redondeos
            if abs(expected_balance - actual_balance) > Decimal("0.01"):
                return False

            current_balance = actual_balance

        return True
