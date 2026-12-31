"""Loopback-only HTTP server for the visual local workspace."""

from __future__ import annotations

import hashlib
import json
import mimetypes
import re
import threading
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from importlib.resources import files
from pathlib import Path
from tempfile import TemporaryDirectory
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from dq_questionbank.formats.docx import DocxExporter
from dq_questionbank.models import QuestionSet

from .case_database import CaseDatabase, CaseDatabaseError, SyntheticCaseDatabase
from .document_import import convert_document
from .stem_search import StemSearchIndex
from .storage import WorkspaceStorage
from .validation import ValidationError, validate_question_set

_MAX_BODY_BYTES = 5 * 1024 * 1024
_PAPER_ROUTE = re.compile(r"^/api/papers/([^/]+)$")
_SET_ROUTE = re.compile(r"^/api/sets/([^/]+)$")
_STEM_SEARCH_ROUTE = re.compile(r"^/api/sets/([^/]+)/stem-search$")
_KATEX_FONT_FILES = {
    "KaTeX_AMS-Regular.woff2",
    "KaTeX_Caligraphic-Bold.woff2",
    "KaTeX_Caligraphic-Regular.woff2",
    "KaTeX_Fraktur-Bold.woff2",
    "KaTeX_Fraktur-Regular.woff2",
    "KaTeX_Main-Bold.woff2",
    "KaTeX_Main-BoldItalic.woff2",
    "KaTeX_Main-Italic.woff2",
    "KaTeX_Main-Regular.woff2",
    "KaTeX_Math-BoldItalic.woff2",
    "KaTeX_Math-Italic.woff2",
    "KaTeX_SansSerif-Bold.woff2",
    "KaTeX_SansSerif-Italic.woff2",
    "KaTeX_SansSerif-Regular.woff2",
    "KaTeX_Script-Regular.woff2",
    "KaTeX_Size1-Regular.woff2",
    "KaTeX_Size2-Regular.woff2",
    "KaTeX_Size3-Regular.woff2",
    "KaTeX_Size4-Regular.woff2",
    "KaTeX_Typewriter-Regular.woff2",
}
_STATIC_FILES = {
    "/": "index.html",
    "/app.js": "app.js",
    "/quality_review.js": "quality_review.js",
    "/teaching_index.js": "teaching_index.js",
    "/paper_archive.js": "paper_archive.js",
    "/embedded_image.js": "embedded_image.js",
    "/import_review.js": "import_review.js",
    "/draft_recovery.js": "draft_recovery.js",
    "/fetch_with_retries.js": "fetch_with_retries.js",
    "/formula.js": "formula.js",
    "/pagination.js": "pagination.js",
    "/rich_edit.js": "rich_edit.js",
    "/table_edit.js": "table_edit.js",
    "/styles.css": "styles.css",
    "/vendor/katex/katex.min.css": "vendor/katex/katex.min.css",
    "/vendor/katex/katex.min.js": "vendor/katex/katex.min.js",
}
_STATIC_FILES.update(
    {
        f"/vendor/katex/fonts/{filename}": f"vendor/katex/fonts/{filename}"
        for filename in _KATEX_FONT_FILES
    }
)


def _revision(payload: dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    return f'"{hashlib.sha256(canonical).hexdigest()}"'


def _validate_paper_layout(payload: dict[str, Any]) -> None:
    layout = payload.get("metadata", {}).get("org.dqquestionbank.paper", {})
    if not isinstance(layout, dict):
        raise ValidationError("Paper layout must be an object.")
    if "sections" not in layout:
        return
    sections = layout["sections"]
    if not isinstance(sections, list) or not sections:
        raise ValidationError("Paper sections must be a nonempty list.")
    titles: set[str] = set()
    ids: list[str] = []
    for section in sections:
        if not isinstance(section, dict):
            raise ValidationError("Expected a paper section object.")
        title = section.get("title")
        if not isinstance(title, str) or title != title.strip() or len(title) > 80:
            raise ValidationError("Each section needs a title of at most 80 characters.")
        if title.casefold() in titles:
            raise ValidationError("Section titles must be unique.")
        titles.add(title.casefold())
        entries = section.get("questions")
        if not isinstance(entries, list) or not entries:
            raise ValidationError("Each saved section must contain questions.")
        for entry in entries:
            if not isinstance(entry, dict) or not isinstance(entry.get("id"), str):
                raise ValidationError("A section entry must identify a question.")
            points = entry.get("points")
            if type(points) is not int or not 0 <= points <= 1000:
                raise ValidationError("Question points must be an integer from 0 to 1000.")
            ids.append(entry["id"])
    if ids != [question["id"] for question in payload["questions"]]:
        raise ValidationError("Sections must match paper question IDs and order.")


def create_server(
    workspace: Path,
    host: str = "127.0.0.1",
    port: int = 8766,
    case_database: Path | None = None,
) -> ThreadingHTTPServer:
    """Create a server bound only to a loopback address."""
    if host not in {"127.0.0.1", "::1", "localhost"}:
        raise ValueError("DQ QuestionBank Local only permits loopback hosts.")
    storage = WorkspaceStorage(workspace)
    case = SyntheticCaseDatabase() if case_database is None else CaseDatabase(case_database)
    stem_search = StemSearchIndex(storage)

    class WorkspaceHandler(_Handler):
        workspace_storage = storage
        paper_archive = WorkspaceStorage(workspace, archive=True)
        workspace_key = hashlib.sha256(str(storage.root.resolve()).encode()).hexdigest()
        write_lock = threading.Lock()
        public_case = case
        stem_search_index = stem_search

    return ThreadingHTTPServer((host, port), WorkspaceHandler)


class _Handler(BaseHTTPRequestHandler):
    workspace_storage: WorkspaceStorage
    paper_archive: WorkspaceStorage
    workspace_key: str
    write_lock: threading.Lock
    public_case: CaseDatabase
    stem_search_index: StemSearchIndex
    server_version = "DQQuestionBankLocal/0.1"
    sys_version = ""

    def do_GET(self) -> None:  # noqa: N802
        parsed = urlparse(self.path)
        path = parsed.path
        if path == "/api/papers":
            self._send_json(HTTPStatus.OK, {"papers": self.paper_archive.list_sets()})
            return
        paper_match = _PAPER_ROUTE.fullmatch(path)
        if paper_match:
            self._serve_paper(unquote(paper_match.group(1)))
            return
        if path == "/api/sets":
            self._send_json(HTTPStatus.OK, {"sets": self.workspace_storage.list_sets()})
            return
        if path == "/api/workspace":
            self._send_json(HTTPStatus.OK, {"mode": "local-only"})
            return
        if path == "/api/case":
            try:
                self._send_json(HTTPStatus.OK, self.public_case.info())
            except CaseDatabaseError as exc:
                self._send_error(HTTPStatus.BAD_REQUEST, str(exc))
            return
        search_match = _STEM_SEARCH_ROUTE.fullmatch(path)
        if search_match:
            try:
                query = parse_qs(parsed.query, keep_blank_values=True).get("q", [""])[0]
                result = self.stem_search_index.search(unquote(search_match.group(1)), query)
            except FileNotFoundError:
                self._send_error(HTTPStatus.NOT_FOUND, "Question set not found.")
                return
            except (ValueError, OSError, json.JSONDecodeError):
                self._send_error(HTTPStatus.BAD_REQUEST, "Stem search cannot be read safely.")
                return
            self._send_json(HTTPStatus.OK, result)
            return
        match = _SET_ROUTE.fullmatch(path)
        if match:
            self._serve_set(unquote(match.group(1)))
            return
        if path in _STATIC_FILES:
            self._serve_static(_STATIC_FILES[path])
            return
        self._send_error(HTTPStatus.NOT_FOUND, "Not found.")

    def do_POST(self) -> None:  # noqa: N802
        if not self._mutation_is_same_origin():
            self._send_error(HTTPStatus.FORBIDDEN, "Cross-origin writes are not allowed.")
            return
        path = urlparse(self.path).path
        if path == "/api/case/load":
            if self.headers.get("X-Workspace-Key", self.workspace_key) != self.workspace_key:
                self._send_error(HTTPStatus.PRECONDITION_FAILED, "Workspace changed. Reload.")
                return
            with self.write_lock:
                self._load_public_case()
            return
        if path == "/api/papers":
            self._save_paper()
            return
        if path == "/api/export/docx":
            self._export_docx()
            return
        if path == "/api/import/preview":
            self._preview_import()
            return
        if path == "/api/import/document":
            self._preview_import(convert=True)
            return
        if path != "/api/import":
            self._send_error(HTTPStatus.NOT_FOUND, "Not found.")
            return
        self._save_request(expected_id=None, status=HTTPStatus.CREATED)

    def do_PUT(self) -> None:  # noqa: N802
        if not self._mutation_is_same_origin():
            self._send_error(HTTPStatus.FORBIDDEN, "Cross-origin writes are not allowed.")
            return
        match = _SET_ROUTE.fullmatch(urlparse(self.path).path)
        if not match:
            self._send_error(HTTPStatus.NOT_FOUND, "Not found.")
            return
        self._save_request(expected_id=unquote(match.group(1)), status=HTTPStatus.OK)

    def do_OPTIONS(self) -> None:  # noqa: N802
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Allow", "GET, POST, PUT, OPTIONS")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _load_public_case(self) -> None:
        try:
            info = self.public_case.info()
            if self.workspace_storage.contains(info["id"]):
                payload = self.workspace_storage.load(info["id"])
            else:
                payload = self.public_case.load()
                self.workspace_storage.save(payload)
                self.stem_search_index.invalidate(payload["id"])
        except (CaseDatabaseError, ValidationError, ValueError, OSError) as exc:
            self._send_error(HTTPStatus.BAD_REQUEST, str(exc))
            return
        self._send_json(HTTPStatus.OK, payload, revision=True)

    def _serve_paper(self, paper_id: str) -> None:
        try:
            payload = self.paper_archive.load(paper_id)
            _validate_paper_layout(payload)
        except FileNotFoundError:
            self._send_error(HTTPStatus.NOT_FOUND, "Paper not found.")
            return
        except (ValueError, OSError):
            self._send_error(HTTPStatus.BAD_REQUEST, "Paper cannot be read safely.")
            return
        self._send_json(HTTPStatus.OK, payload, revision=True)

    def _save_paper(self) -> None:
        if self.headers.get("X-Workspace-Key", self.workspace_key) != self.workspace_key:
            self._send_error(HTTPStatus.PRECONDITION_FAILED, "Workspace changed. Reload.")
            return
        try:
            payload = validate_question_set(self._read_request_json())
            if not payload["questions"]:
                raise ValidationError("Add at least one question before saving a paper.")
            _validate_paper_layout(payload)
            with self.write_lock:
                if self.paper_archive.contains(payload["id"]):
                    self._send_error(HTTPStatus.CONFLICT, "Paper ID already exists.")
                    return
                self.paper_archive.save(payload)
        except (ValueError, TypeError, RecursionError) as exc:
            self._send_error(HTTPStatus.BAD_REQUEST, str(exc))
            return
        except OSError:
            self._send_error(HTTPStatus.INTERNAL_SERVER_ERROR, "Unable to save paper.")
            return
        self._send_json(HTTPStatus.CREATED, payload, revision=True)

    def _serve_set(self, question_set_id: str) -> None:
        try:
            payload = self.workspace_storage.load(question_set_id)
        except FileNotFoundError:
            self._send_error(HTTPStatus.NOT_FOUND, "Question set not found.")
            return
        except (ValueError, OSError, json.JSONDecodeError):
            self._send_error(HTTPStatus.BAD_REQUEST, "Question set cannot be read safely.")
            return
        self._send_json(HTTPStatus.OK, payload, revision=True)

    def _export_docx(self) -> None:
        if self.headers.get("X-Workspace-Key", self.workspace_key) != self.workspace_key:
            self._send_error(HTTPStatus.PRECONDITION_FAILED, "Workspace changed. Reload.")
            return
        try:
            payload = validate_question_set(self._read_request_json())
            if not payload["questions"]:
                raise ValidationError("Select at least one question to export.")
            _validate_paper_layout(payload)
            layout = payload.get("metadata", {}).get("org.dqquestionbank.paper", {})
            with TemporaryDirectory(prefix="dq-docx-") as directory:
                output = Path(directory) / "output.docx"
                DocxExporter().dump(
                    QuestionSet.from_dict(payload), output, embedded_only=True,
                    paper_sections=layout.get("sections"),
                )
                data = output.read_bytes()
        except RuntimeError as exc:
            if str(exc).startswith("DOCX support requires:"):
                self._send_error(
                    HTTPStatus.SERVICE_UNAVAILABLE,
                    "Word export requires the docx extra. See the installation guide.",
                )
            else:
                self._send_error(HTTPStatus.INTERNAL_SERVER_ERROR, "Unable to create Word document.")
            return
        except (ValueError, TypeError, RecursionError):
            self._send_error(HTTPStatus.BAD_REQUEST, "The question set cannot be exported to Word.")
            return
        except OSError:
            self._send_error(HTTPStatus.INTERNAL_SERVER_ERROR, "Unable to create Word document.")
            return
        self.send_response(HTTPStatus.OK)
        self.send_header(
            "Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        )
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Disposition", 'attachment; filename="questions.docx"')
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Workspace-Key", self.workspace_key)
        self.end_headers()
        self.wfile.write(data)

    def _preview_import(self, *, convert: bool = False) -> None:
        """Check a candidate without creating a collection or touching the search index."""
        try:
            if convert:
                source = self._read_request_body("application/octet-stream")
                payload = convert_document(
                    source,
                    self.headers.get("X-DQ-Format", ""),
                    self.headers.get("X-DQ-Collection", "document"),
                )
            else:
                payload = self._read_request_json()
            validate_question_set(payload)
            if not payload["questions"]:
                raise ValidationError("Choose a collection with at least one question.")
            exists = self.workspace_storage.contains(payload["id"])
        except (ValueError, TypeError, RecursionError) as exc:
            self._send_error(HTTPStatus.BAD_REQUEST, str(exc))
            return
        summary: dict[str, Any] = {"id_exists": exists, "count": len(payload["questions"])}
        if convert:
            if len(json.dumps(payload, ensure_ascii=False).encode("utf-8")) > _MAX_BODY_BYTES:
                self._send_error(
                    HTTPStatus.BAD_REQUEST, "Converted collection exceeds 5 MiB. Split the file."
                )
                return
            summary["candidate"] = payload
        self._send_json(HTTPStatus.OK, summary)

    def _save_request(self, expected_id: str | None, status: HTTPStatus) -> None:
        try:
            payload = self._read_request_json()
            if expected_id is not None and payload.get("id") != expected_id:
                raise ValidationError("The request id does not match the URL.")
            # Compare and replace as a single operation across this server's handlers.
            with self.write_lock:
                if not self._matches_preconditions(payload.get("id")):
                    self._send_error(
                        HTTPStatus.PRECONDITION_FAILED,
                        "Collection changed or ID already in use. Save a copy or reload.",
                    )
                    return
                self.workspace_storage.save(payload)
                self.stem_search_index.invalidate(payload["id"])
        except (ValidationError, ValueError) as exc:
            self._send_error(HTTPStatus.BAD_REQUEST, str(exc))
            return
        except OSError:
            self._send_error(HTTPStatus.INTERNAL_SERVER_ERROR, "Unable to save question set.")
            return
        self._send_json(status, payload, revision=True)

    def _matches_preconditions(self, identifier: str | None) -> bool:
        if self.headers.get("X-Workspace-Key", self.workspace_key) != self.workspace_key:
            return False
        expected = self.headers.get("If-Match")
        create_only = self.headers.get("If-None-Match") == "*"
        if expected is None and not create_only:
            return True
        if not identifier or not isinstance(identifier, str):
            raise ValidationError("A collection ID is required.")
        if not self.workspace_storage.contains(identifier):
            return expected is None
        if create_only:
            return False
        return expected == _revision(self.workspace_storage.load(identifier))

    def _read_request_body(self, expected_type: str) -> bytes:
        content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if content_type != expected_type:
            raise ValidationError(f"Content-Type must be {expected_type}.")
        content_length = self.headers.get("Content-Length")
        if content_length is None:
            raise ValidationError("Content-Length is required.")
        try:
            size = int(content_length)
        except ValueError as exc:
            raise ValidationError("Content-Length is invalid.") from exc
        if size < 1 or size > _MAX_BODY_BYTES:
            raise ValidationError("Request body must be between 1 byte and 5 MiB.")
        return self.rfile.read(size)

    def _read_request_json(self) -> dict[str, Any]:
        data = self._read_request_body("application/json")
        try:
            payload = json.loads(data.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValidationError("Request body must be valid UTF-8 JSON.") from exc
        if not isinstance(payload, dict):
            raise ValidationError("Request body must be a JSON object.")
        return payload

    def _serve_static(self, filename: str) -> None:
        resource = files("dq_questionbank_local").joinpath("web", *filename.split("/"))
        try:
            content = resource.read_bytes()
        except FileNotFoundError:
            self._send_error(HTTPStatus.NOT_FOUND, "Not found.")
            return
        content_type = (
            "font/woff2"
            if filename.endswith(".woff2")
            else mimetypes.guess_type(filename)[0] or "application/octet-stream"
        )
        self.send_response(HTTPStatus.OK)
        if content_type.startswith("text/") or content_type in {
            "application/javascript",
            "application/json",
        }:
            content_type = f"{content_type}; charset=utf-8"
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(content)

    def _send_json(
        self, status: HTTPStatus, payload: dict[str, Any], *, revision: bool = False
    ) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("X-Workspace-Key", self.workspace_key)
        if revision:
            self.send_header("ETag", _revision(payload))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _send_error(self, status: HTTPStatus, message: str) -> None:
        self._send_json(status, {"error": message})

    def _mutation_is_same_origin(self) -> bool:
        host = self.headers.get("Host", "")
        host_name = urlparse(f"//{host}").hostname
        if host_name not in {"127.0.0.1", "::1", "localhost"}:
            return False
        fetch_site = self.headers.get("Sec-Fetch-Site")
        if fetch_site and fetch_site not in {"same-origin", "none"}:
            return False
        origin = self.headers.get("Origin")
        if origin:
            parsed_origin = urlparse(origin)
            if parsed_origin.scheme != "http" or parsed_origin.netloc != host:
                return False
        return True

    def end_headers(self) -> None:
        self.send_header("Content-Security-Policy", "default-src 'self'; object-src 'none'")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, format: str, *args: object) -> None:
        """Keep request logs free of request bodies and question content."""
        return
