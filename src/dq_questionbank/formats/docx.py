"""DOCX import and export using an explicit, portable document convention."""

from __future__ import annotations

import base64
import hashlib
import mimetypes
from io import BytesIO
from pathlib import Path
from typing import Any

from ..models import Answer, Asset, Choice, Content, ContentBlock, Question, QuestionSet

_FORMULA_STYLE = "DQ Formula"
_IMAGE_HEADERS = {
    "image/png": b"\x89PNG\r\n\x1a\n",
    "image/jpeg": b"\xff\xd8\xff",
}
_MAX_IMAGE_BYTES = 1_000_000


def _embedded_picture(uri: str) -> BytesIO | None:
    if not uri.startswith("data:"):
        return None
    header, _, encoded = uri.partition(",")
    signatures = next(
        (signature for media, signature in _IMAGE_HEADERS.items()
         if header.lower() == f"data:{media};base64"),
        None,
    )
    if not signatures or not encoded or len(encoded) > 4 * ((_MAX_IMAGE_BYTES + 2) // 3):
        return None
    try:
        data = base64.b64decode(encoded, validate=True)
    except ValueError:
        return None
    if not data.startswith(signatures) or len(data) > _MAX_IMAGE_BYTES:
        return None
    return BytesIO(data)


def _require_docx():
    try:
        import docx
    except ImportError as exc:
        raise RuntimeError(
            "DOCX support requires: pip install 'dq-questionbank-core[docx]'"
        ) from exc
    return docx


def _append_content(
    paragraph, content: Content, assets: dict[str, Asset], assets_base: Path | None
) -> None:
    for block in content.blocks:
        if block.type == "text":
            paragraph.add_run(block.text or "")
        elif block.type == "math":
            delimiter = "$$" if block.metadata.get("display") else "$"
            run = paragraph.add_run(f"{delimiter}{block.latex or ''}{delimiter}")
            run.style = _FORMULA_STYLE
        elif block.type == "code":
            paragraph.add_run(block.text or "")
        elif block.type == "line_break":
            paragraph.add_run().add_break()
        elif block.type == "image":
            asset = assets.get(block.asset_id or "")
            if asset and asset.uri.startswith("data:"):
                picture = _embedded_picture(asset.uri)
                if picture:
                    from docx.image.exceptions import InvalidImageStreamError, UnrecognizedImageError

                    run = paragraph.add_run()
                    try:
                        shape = run.add_picture(picture)
                    except (InvalidImageStreamError, UnrecognizedImageError, ValueError, OSError):
                        pass
                    else:
                        shape._inline.docPr.set("descr", block.alt_text or asset.id)
                        continue
            if (
                assets_base is not None and asset and not asset.uri.startswith("data:")
                and not Path(asset.uri).is_absolute() and "://" not in asset.uri
            ):
                image_path = (assets_base / asset.uri).resolve()
                try:
                    image_path.relative_to(assets_base.resolve())
                    if image_path.is_file():
                        paragraph.add_run(f"[Image: {block.alt_text or asset.id}] ")
                        paragraph.add_run().add_picture(str(image_path))
                        continue
                except (OSError, ValueError):
                    pass
            paragraph.add_run(f"[Image asset: {block.asset_id or 'missing'}]")
        elif block.type == "table":
            paragraph.add_run(" | ".join(" / ".join(row) for row in (block.rows or [])))


class DocxExporter:
    format_name = "docx"
    extensions = (".docx",)

    def dump(self, question_set: QuestionSet, target: Path, **options: Any) -> None:
        docx = _require_docx()
        document = docx.Document()
        from docx.enum.style import WD_STYLE_TYPE

        document.styles.add_style(_FORMULA_STYLE, WD_STYLE_TYPE.CHARACTER)
        document.core_properties.title = question_set.title
        document.core_properties.subject = "Structured educational questions"
        document.add_heading(question_set.title, level=0)
        if question_set.description:
            document.add_paragraph(question_set.description)
        assets_base = None
        if not options.get("embedded_only"):
            assets_base = Path(options.get("assets_base") or target.parent)
        sections = options.get("paper_sections")
        if isinstance(sections, list) and sections:
            questions = {question.id: question for question in question_set.questions}
            total = sum(item["points"] for section in sections for item in section["questions"])
            document.add_paragraph(f"Total points: {total}")
            for section in sections:
                document.add_heading(section["title"] or "Unsectioned", level=1)
                for item in section["questions"]:
                    question = questions[item["id"]]
                    self._write_question(document, question, assets_base, level=2)
                    document.add_paragraph(f"Points: {item['points']}")
        else:
            for question in question_set.questions:
                self._write_question(document, question, assets_base)
        target.parent.mkdir(parents=True, exist_ok=True)
        document.save(target)

    def _write_question(
        self,
        document,
        question: Question,
        assets_base: Path | None,
        *,
        level: int = 1,
        parent_id: str | None = None,
    ) -> None:
        document.add_heading(f"Question {question.id}", level=min(level, 9))
        marker_text = f"Type: {question.type} | Language: {question.language}"
        if parent_id:
            marker_text += f" | Parent: {parent_id}"
        document.add_paragraph(marker_text)
        assets = {item.id: item for item in question.assets}
        stem = document.add_paragraph("Question: ")
        _append_content(stem, question.stem, assets, assets_base)
        for choice in question.choices:
            paragraph = document.add_paragraph(style="List Bullet")
            paragraph.add_run(f"[{choice.id}] ")
            _append_content(paragraph, choice.content, assets, assets_base)
        if question.answer:
            document.add_paragraph(f"Answer: {question.answer.kind}:{question.answer.value}")
        if question.solution:
            paragraph = document.add_paragraph("Solution: ")
            _append_content(paragraph, question.solution, assets, assets_base)
        for hint in question.hints:
            paragraph = document.add_paragraph("Hint: ")
            _append_content(paragraph, hint, assets, assets_base)
        for subquestion in question.subquestions:
            self._write_question(
                document, subquestion, assets_base, level=level + 1, parent_id=question.id
            )


class DocxImporter:
    format_name = "docx"
    extensions = (".docx",)

    def load(self, source: Path, **options: Any) -> QuestionSet:
        docx = _require_docx()
        document = docx.Document(source)
        assets_dir = Path(options.get("assets_dir") or source.with_name(f"{source.stem}_assets"))
        flat_questions: list[Question] = []
        parent_ids: dict[str, str] = {}
        current: Question | None = None
        current_parent_id: str | None = None
        has_marked_questions = any(
            paragraph.text.strip().startswith("Question ")
            and paragraph.style.name.startswith("Heading")
            for paragraph in document.paragraphs
        )
        for paragraph in document.paragraphs:
            value = paragraph.text.strip()
            if value.startswith("Question ") and paragraph.style.name.startswith("Heading"):
                if current:
                    flat_questions.append(current)
                    if current_parent_id:
                        parent_ids[current.id] = current_parent_id
                current = Question(
                    value[len("Question ") :].strip(), "short_answer", Content(), "en"
                )
                current_parent_id = None
                continue
            if current is None and (
                not value
                or has_marked_questions
                or paragraph.style.name in {"Title", "Subtitle"}
                or value == (document.core_properties.title or "")
            ):
                continue
            if current is None and value:
                current = Question(f"q{len(flat_questions) + 1}", "short_answer", Content(), "en")
            if current is None:
                continue
            if value.startswith("Type: "):
                fields = dict(
                    part.strip().split(": ", 1) for part in value.split("|") if ": " in part
                )
                current.type = fields.get("Type", current.type)
                current.language = fields.get("Language", current.language)
                current_parent_id = fields.get("Parent")
                continue
            if value == "Question:" or value.startswith("Question: "):
                current.stem = self._paragraph_content(
                    paragraph, value[len("Question: ") :], current, assets_dir
                )
            elif value.startswith("[") and "]" in value:
                choice_id, choice_text = value[1:].split("]", 1)
                prefix = f"[{choice_id}]"
                current.choices.append(Choice(choice_id.strip(), self._paragraph_content(
                    paragraph, choice_text.strip(), current, assets_dir, prefix=prefix
                )))
            elif value.startswith("Answer: "):
                raw = value[len("Answer: ") :]
                kind, separator, answer_value = raw.partition(":")
                if separator:
                    parsed_value: Any = (
                        [
                            part.strip()
                            for part in answer_value.strip("[]")
                            .replace("'", "")
                            .replace('"', "")
                            .split(",")
                        ]
                        if kind == "choices"
                        else answer_value
                    )
                    current.answer = Answer(kind, parsed_value)
                else:
                    current.answer = Answer("text", raw)
            elif value == "Solution:" or value.startswith("Solution: "):
                current.solution = self._paragraph_content(
                    paragraph, value[len("Solution: ") :], current, assets_dir
                )
            elif value == "Hint:" or value.startswith("Hint: "):
                current.hints.append(
                    self._paragraph_content(paragraph, value[len("Hint: ") :], current, assets_dir)
                )
            elif value and not current.stem.blocks:
                current.stem = Content.text(value)
        if current:
            flat_questions.append(current)
            if current_parent_id:
                parent_ids[current.id] = current_parent_id
        by_id = {question.id: question for question in flat_questions}
        questions: list[Question] = []
        for question in flat_questions:
            parent = by_id.get(parent_ids.get(question.id, ""))
            if parent is None:
                questions.append(question)
            else:
                parent.subquestions.append(question)
        return QuestionSet(
            id=source.stem,
            title=document.core_properties.title or source.stem,
            questions=questions,
            language="en",
        )

    def _paragraph_content(
        self, paragraph, text: str, question: Question, assets_dir: Path, *, prefix: str | None = None
    ) -> Content:
        if prefix is None:
            prefix = paragraph.text.lstrip().partition(":")[0] + ":"
        remaining_prefix = len(paragraph.text) - len(paragraph.text.lstrip()) + len(prefix)
        blocks = []
        for run in paragraph.runs:
            value = run.text
            consumed = min(len(value), remaining_prefix)
            value = value[consumed:]
            remaining_prefix -= consumed
            if value and run.style.name == _FORMULA_STYLE:
                delimiter = "$$" if value.startswith("$$") else "$"
                if (value.startswith(delimiter) and value.endswith(delimiter)
                        and len(value) > 2 * len(delimiter)):
                    blocks.append(ContentBlock(
                        type="math", latex=value[len(delimiter):-len(delimiter)],
                        metadata={"display": True} if delimiter == "$$" else {},
                    ))
                else:
                    blocks.append(ContentBlock(type="text", text=value))
            elif value:
                if not blocks:
                    value = value.lstrip()
                if value:
                    blocks.append(ContentBlock(type="text", text=value))
            for drawing in run._r:
                if not drawing.tag.endswith("}drawing"):
                    continue
                alt = next((node.get("descr") for node in drawing.iter()
                            if node.tag.endswith("}docPr")), None)
                for element in drawing.iter():
                    if not element.tag.endswith("}blip"):
                        continue
                    image = self._import_picture(element, paragraph, question, assets_dir, alt)
                    if image is not None:
                        blocks.append(image)
        return Content(blocks or ([ContentBlock(type="text", text=text)] if text else []))

    @staticmethod
    def _import_picture(element, paragraph, question, assets_dir, alt) -> ContentBlock | None:
        relationship_id = element.get(
            "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed"
        )
        part = paragraph.part.related_parts.get(relationship_id)
        if part is None:
            return None
        blob = part.blob
        digest = hashlib.sha256(blob).hexdigest()
        suffix = Path(str(getattr(part, "partname", "image.bin"))).suffix or ".bin"
        asset_id = f"asset-{digest[:12]}"
        assets_dir.mkdir(parents=True, exist_ok=True)
        output_path = assets_dir / f"{asset_id}{suffix}"
        output_path.write_bytes(blob)
        relative_uri = f"{assets_dir.name}/{output_path.name}"
        if all(asset.id != asset_id for asset in question.assets):
            question.assets.append(Asset(
                asset_id, "image", relative_uri, mimetypes.guess_type(output_path.name)[0], digest,
            ))
        return ContentBlock(type="image", asset_id=asset_id, alt_text=alt or "Imported image")
