"""Convert supported documents to transient canonical review candidates."""

from __future__ import annotations

import base64
import re
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any
from xml.etree.ElementTree import ParseError
from zipfile import BadZipFile, ZipFile

from dq_questionbank.exceptions import FormatError
from dq_questionbank.registry import default_registry

from .validation import ValidationError

_EXTENSIONS = {"markdown": ".md", "latex": ".tex", "docx": ".docx"}
_RASTER_TYPES = {"image/png", "image/jpeg", "image/webp"}
_MAX_EXPANDED_BYTES = 32 * 1024 * 1024
_MAX_EMBEDDED_BYTES = 1_000_000


def _check_word_package(source: Path) -> None:
    # Inspect sizes only. The existing Word adapter reads parts without extracting the ZIP.
    with ZipFile(source) as archive:
        parts = archive.infolist()
        if sum(part.file_size for part in parts) > _MAX_EXPANDED_BYTES or len(parts) > 1_000:
            raise ValidationError("Expanded Word document exceeds the preview limits.")
        if len({part.filename for part in parts}) != len(parts):
            raise ValidationError("Word document contains repeated package parts.")


def _embed_extracted_images(questions: list[dict[str, Any]], assets: Path) -> None:
    for question in questions:
        for asset in question.get("assets", []):
            # The adapter creates names from the embedded part bytes inside this temporary directory.
            name = Path(asset["uri"]).name
            if not re.fullmatch(r"asset-[0-9a-f]{12}\.[A-Za-z0-9]+", name):
                raise ValidationError("Word adapter returned an unexpected asset reference.")
            if asset.get("media_type") not in _RASTER_TYPES:
                raise ValidationError("Word images must use PNG, JPEG or WebP. Convert and try again.")
            path = assets / name
            if path.stat().st_size > _MAX_EMBEDDED_BYTES:
                raise ValidationError("A Word image exceeds 1,000,000 bytes. Resize it and try again.")
            encoded = base64.b64encode(path.read_bytes()).decode("ascii")
            asset["uri"] = f"data:{asset['media_type']};base64,{encoded}"
        _embed_extracted_images(question.get("subquestions", []), assets)


def convert_document(data: bytes, input_format: str, suggested_id: str = "document") -> dict[str, Any]:
    """Use the public adapters and keep their temporary files out of the workspace."""
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,127}", suggested_id):
        raise ValidationError("Choose a safe collection identifier.")
    extension = _EXTENSIONS.get(input_format)
    if extension is None:
        raise ValidationError("Choose a Markdown, LaTeX or Word document.")
    try:
        with TemporaryDirectory(prefix="dq-intake-") as directory:
            root = Path(directory)
            source = root / f"{suggested_id}{extension}"
            source.write_bytes(data)
            assets = root / "assets"
            if input_format == "docx":
                _check_word_package(source)
            importer = default_registry().importer(input_format)
            payload = importer.load(source, assets_dir=assets).to_dict()
            if input_format == "docx":
                _embed_extracted_images(payload["questions"], assets)
            return payload
    except ValidationError:
        raise
    except RuntimeError as exc:
        if input_format == "docx" and str(exc).startswith("DOCX support requires:"):
            raise ValidationError(
                "Word import requires the optional docx dependencies. Install them and restart the app."
            ) from exc
        raise ValidationError("Unable to read this document with the selected adapter.") from exc
    except (BadZipFile, FormatError, OSError, ParseError, ValueError, TypeError, KeyError,
            AttributeError, RecursionError) as exc:
        raise ValidationError("Unable to read this document with the selected adapter.") from exc
