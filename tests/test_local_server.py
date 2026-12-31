import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path

from dq_questionbank_local.server import create_server


def sample_payload():
    return {
        "schema_version": "1.0",
        "id": "synthetic-set",
        "title": "Synthetic set",
        "language": "en",
        "questions": [
            {
                "schema_version": "1.0",
                "id": "q-1",
                "type": "short_answer",
                "language": "en",
                "stem": {"blocks": [{"type": "text", "text": "Example"}]},
            }
        ],
    }


class LocalServerTests(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.server = create_server(Path(self.temporary_directory.name), port=0)
        self.thread = threading.Thread(target=self.server.serve_forever)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.thread.join()
        self.server.server_close()
        self.temporary_directory.cleanup()

    def request(self, method, path, payload=None, **conditions):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        body = None if payload is None else json.dumps(payload)
        headers = (
            {}
            if body is None
            else {"Content-Type": "application/json", "Content-Length": str(len(body.encode()))}
        )
        connection.request(method, path, body=body, headers={**headers, **conditions})
        response = connection.getresponse()
        self.etag = response.getheader("ETag")
        self.scope = response.getheader("X-Workspace-Key")
        data = (
            json.loads(response.read())
            if response.getheader("Content-Type", "").startswith("application/json")
            else None
        )
        connection.close()
        return response.status, data

    def test_editor_rejects_stale_updates_and_duplicate_creation(self):
        path = "/api/sets/synthetic-set"
        original = sample_payload()
        create = {"If-None-Match": "*"}
        self.assertEqual(201, self.request("POST", "/api/import", original, **create)[0])
        first = self.etag
        self.assertTrue(first)
        self.assertEqual(200, self.request("GET", path)[0])
        self.assertEqual(first, self.etag)
        current = {**original, "title": "Second revision"}
        self.assertEqual(200, self.request("PUT", path, current, **{"If-Match": first})[0])
        self.assertNotEqual(first, self.etag)
        self.assertEqual(412, self.request("PUT", path, original, **{"If-Match": first})[0])
        self.assertEqual(412, self.request("PUT", path, original, **create)[0])
        self.assertEqual(412, self.request("POST", "/api/import", original, **create)[0])
        self.assertEqual((200, current), self.request("GET", path))

    def test_editor_rejects_missing_base_and_different_workspace(self):
        path = "/api/sets/synthetic-set"
        self.request("GET", "/api/sets")
        scope = self.scope
        self.assertRegex(scope, r"^[0-9a-f]{64}$")
        for condition in [{"If-Match": '"gone"'}, {"X-Workspace-Key": "other"}]:
            self.assertEqual(412, self.request("PUT", path, sample_payload(), **condition)[0])
        self.assertEqual(404, self.request("GET", path)[0])
        self.assertEqual(
            412, self.request("POST", "/api/case/load", **{"X-Workspace-Key": "other"})[0]
        )
        self.assertEqual([], self.request("GET", "/api/sets")[1]["sets"])
        self.assertEqual(scope, self.scope)

    def test_document_preview_reuses_markdown_adapter_without_saving(self):
        markdown = b"# Synthetic set\n\n## Question `md-1` (short_answer)\n\nFind $2^2$.\n"
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        try:
            connection.request(
                "POST", "/api/import/document", body=markdown, headers={
                    "Content-Type": "application/octet-stream",
                    "X-DQ-Format": "markdown",
                    "X-DQ-Collection": "markdown-sample",
                }
            )
            response = connection.getresponse()
            result = json.loads(response.read())
        finally:
            connection.close()
        self.assertEqual(200, response.status)
        self.assertEqual("markdown-sample", result["candidate"]["id"])
        self.assertEqual("md-1", result["candidate"]["questions"][0]["id"])
        self.assertFalse(result["id_exists"])
        self.assertEqual([], self.request("GET", "/api/sets")[1]["sets"])

    def test_import_preview_never_persists_or_overwrites(self):
        candidate = sample_payload()
        path = "/api/import/preview"
        self.assertEqual((200, {"count": 1, "id_exists": False}), self.request("POST", path, candidate))
        self.assertEqual([], self.request("GET", "/api/sets")[1]["sets"])
        self.assertEqual(201, self.request("POST", "/api/import", candidate)[0])
        replacement = {**candidate, "title": "Different title"}
        self.assertEqual((200, {"count": 1, "id_exists": True}), self.request("POST", path, replacement))
        self.assertEqual(
            412, self.request("POST", "/api/import", replacement, **{"If-None-Match": "*"})[0]
        )
        self.assertEqual(candidate, self.request("GET", "/api/sets/synthetic-set")[1])

    def test_import_preview_rejects_unsafe_or_invalid_sources(self):
        candidate = sample_payload()
        with_image = sample_payload()
        with_image["questions"][0]["stem"]["blocks"] = [{"type": "image", "asset_id": "missing"}]
        for invalid in (
            {**candidate, "id": "../other"},
            {**candidate, "questions": []},
            {**candidate, "questions": candidate["questions"] * 2},
            with_image,
        ):
            with self.subTest(payload=invalid):
                self.assertEqual(400, self.request("POST", "/api/import/preview", invalid)[0])
        self.assertEqual([], self.request("GET", "/api/sets")[1]["sets"])

    def test_paper_snapshot_is_separate_and_cannot_be_replaced(self):
        source = sample_payload()
        self.assertEqual(201, self.request("POST", "/api/import", source)[0])
        question_id = source["questions"][0]["id"]
        sections = [{"title": "Part I", "questions": [{"id": question_id, "points": 5}]}]
        paper = {
            **source, "id": "synthetic-paper", "title": "First synthetic paper",
            "metadata": {"org.dqquestionbank.paper": {"sections": sections}},
        }
        self.assertEqual((201, paper), self.request("POST", "/api/papers", paper))
        self.assertEqual(409, self.request("POST", "/api/papers", {**paper, "title": "New title"})[0])
        source["questions"][0]["stem"]["blocks"][0]["text"] = "Revised source"
        self.assertEqual(200, self.request("PUT", "/api/sets/synthetic-set", source)[0])
        status, stored = self.request("GET", "/api/papers/synthetic-paper")
        self.assertEqual(200, status)
        self.assertEqual("Example", stored["questions"][0]["stem"]["blocks"][0]["text"])
        self.assertEqual(sections, stored["metadata"]["org.dqquestionbank.paper"]["sections"])
        for invalid in [
            [{"title": "Part I", "questions": [{"id": "unknown", "points": 5}]}],
            [{"title": "Part I", "questions": [{"id": source["questions"][0]["id"], "points": -1}]}],
        ]:
            broken = {**paper, "id": "invalid-paper", "metadata": {
                "org.dqquestionbank.paper": {"sections": invalid},
            }}
            self.assertEqual(400, self.request("POST", "/api/papers", broken)[0])
        self.assertEqual(404, self.request("GET", "/api/papers/invalid-paper")[0])
        self.assertEqual(["synthetic-paper"], [
            item["id"] for item in self.request("GET", "/api/papers")[1]["papers"]
        ])
        self.assertEqual(["synthetic-set"], [
            item["id"] for item in self.request("GET", "/api/sets")[1]["sets"]
        ])

    def test_import_list_and_load(self):
        status, body = self.request("POST", "/api/import", sample_payload())
        self.assertEqual(201, status)
        self.assertEqual("synthetic-set", body["id"])
        status, body = self.request("GET", "/api/sets")
        self.assertEqual(200, status)
        self.assertEqual(["synthetic-set"], [item["id"] for item in body["sets"]])
        status, body = self.request("GET", "/api/sets/synthetic-set")
        self.assertEqual(200, status)
        self.assertEqual(sample_payload(), body)

    def test_serves_local_visual_workspace(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/")
        response = connection.getresponse()
        page = response.read().decode("utf-8")
        connection.close()
        self.assertEqual(200, response.status)
        self.assertIn("DQ QuestionBank Local", page)
        for required_control in (
            'id="question-bank-nav"',
            'id="paper-nav"',
            'id="import-nav"',
            'id="editor-nav"',
            'id="data-nav"',
            'id="quality-nav"',
            'id="review-nav"',
            'id="export-nav"',
            'id="question-search"',
            'id="question-search-mode"',
            'id="search-mode-help"',
            'id="question-year"',
            'id="question-search-scope"',
            'id="collection-search"',
            'id="subject-filter"',
            'id="type-filter"',
            'id="question-results"',
            'id="question-list"',
            'id="editor-question-select"',
            'id="editor-field-nav"',
            'class="question-choice-answer"',
            'class="question-grade"',
            'class="question-category"',
            'class="question-difficulty"',
            'class="question-tags"',
            'add-choice',
            'id="paper-view"',
            'id="import-view"',
            'id="data-view"',
            'id="quality-view"',
            'id="review-view"',
            'id="export-view"',
        ):
            self.assertIn(required_control, page)

        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/app.js")
        response = connection.getresponse()
        script = response.read().decode("utf-8")
        connection.close()
        self.assertEqual(200, response.status)
        self.assertIn('document.createElement("table")', script)
        self.assertIn("globalThis.katex.render", script)
        self.assertIn("function renderTextWithMath(container, value, annotate = false)", script)
        self.assertIn("renderTextWithMath(cell, value)", script)
        self.assertIn("renderTextWithMath(value, answer)", script)
        self.assertIn('throwOnError: true', script)
        self.assertIn("function renderQuestionResults()", script)
        self.assertIn("function makeQuestionCard(question, index", script)
        self.assertIn('id="teaching-view"', page)
        status, _ = self.request("GET", "/teaching_index.js")
        self.assertEqual(200, status)
        self.assertIn("function updateEditorSelection()", script)
        self.assertIn("function renderPaperCenter()", script)
        self.assertIn("function renderImportCenter()", script)
        self.assertIn("function renderBankData()", script)
        self.assertIn("function runQualityChecks()", script)
        self.assertIn('id="quality-return"', page)
        self.assertIn('id="quality-review-filter"', page)
        status, _ = self.request("GET", "/quality_review.js")
        self.assertEqual(200, status)
        self.assertIn("function renderReviewCenter()", script)
        self.assertIn("function renderExportCenter()", script)
        self.assertIn("function paperPayload()", script)
        self.assertIn("function refreshChoiceAnswerControls", script)
        self.assertIn("function editorValidationIssues", script)
        self.assertIn("function parseEditableContent", script)
        self.assertIn("function setSaveInFlight", script)
        self.assertIn("dqDraftRecovery.flush()", script)
        self.assertIn("question.choices = rows.map", script)
        self.assertIn('searchScope.value === "all"', script)
        self.assertIn('function scheduleStemSearch()', script)
        self.assertIn('result.mode === "fts5-phrase"', script)
        self.assertIn("question.source?.year ?? question.metadata?.year", script)
        self.assertIn("Expand answer and solution", script)
        self.assertNotIn("innerHTML", script)

        static_checks = (
            ("/formula.js", "javascript", b"parseDelimitedText"),
            ("/vendor/katex/katex.min.js", "javascript", b"KaTeX"),
            ("/vendor/katex/katex.min.css", "text/css", b".katex"),
            ("/vendor/katex/fonts/KaTeX_Main-Regular.woff2", "font/woff2", b"wOF2"),
        )
        for path, content_type, marker in static_checks:
            with self.subTest(path=path):
                connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
                connection.request("GET", path)
                response = connection.getresponse()
                content = response.read()
                connection.close()
                self.assertEqual(200, response.status)
                self.assertIn(content_type, response.getheader("Content-Type"))
                self.assertTrue(content.startswith(marker) or marker in content)

    def test_stem_search_endpoint_tracks_saves_and_validates_query(self):
        payload = sample_payload()
        payload["questions"][0]["stem"]["blocks"][0]["text"] = "A synthetic cobalt compass."
        self.assertEqual(201, self.request("POST", "/api/import", payload)[0])
        status, body = self.request("GET", "/api/sets/synthetic-set/stem-search?q=cobalt")
        self.assertEqual(200, status)
        self.assertEqual(["q-1"], body["ids"])
        self.assertIn(body["mode"], {"fts5-phrase", "substring-fallback"})
        payload["questions"][0]["stem"]["blocks"][0]["text"] = "A synthetic copper compass."
        self.assertEqual(200, self.request("PUT", "/api/sets/synthetic-set", payload)[0])
        old_result = self.request("GET", "/api/sets/synthetic-set/stem-search?q=cobalt")[1]
        new_result = self.request("GET", "/api/sets/synthetic-set/stem-search?q=copper")[1]
        self.assertEqual([], old_result["ids"])
        self.assertEqual(["q-1"], new_result["ids"])
        self.assertEqual(400, self.request("GET", "/api/sets/synthetic-set/stem-search?q=")[0])
        self.assertEqual(404, self.request("GET", "/api/sets/missing/stem-search?q=copper")[0])

    def test_editor_empty_choices_hint_names_next_action(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/")
        response = connection.getresponse()
        page = response.read().decode("utf-8")
        connection.close()
        self.assertEqual(200, response.status)
        self.assertIn("No choices yet.", page)
        self.assertIn('Use "Add choice" to create option A', page)
        self.assertIn("correct-answer control fills in as choices are added", page)

    def test_public_case_load_failure_state_supports_retry(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/")
        response = connection.getresponse()
        page = response.read().decode("utf-8")
        connection.close()
        self.assertEqual(200, response.status)
        self.assertIn('<p id="case-load-error" class="case-load-error" hidden></p>', page)

        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/app.js")
        response = connection.getresponse()
        script = response.read().decode("utf-8")
        connection.close()
        self.assertIn('querySelector("#case-load-error")', script)
        self.assertIn("caseLoadError.hidden = false", script)
        self.assertIn("caseLoadError.hidden = true", script)
        self.assertIn('Choose "Open public case" to try again.', script)
        self.assertIn('request("/api/case/load"', script)

        status, payload = self.request("POST", "/api/case/load")
        self.assertEqual(200, status)
        self.assertEqual("synthetic-database-case", payload["id"])

    def test_source_year_filter_contract(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/")
        response = connection.getresponse()
        page = response.read().decode("utf-8")
        connection.close()
        self.assertEqual(200, response.status)
        self.assertIn('id="question-year"', page)
        self.assertIn('placeholder="All"', page)

        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/app.js")
        response = connection.getresponse()
        script = response.read().decode("utf-8")
        connection.close()
        self.assertIn(
            'question.source?.year ?? question.metadata?.year ?? ""', script
        )
        self.assertIn("String(questionYear) !== year", script)
        self.assertIn("yearInput.addEventListener(\"input\", applyQuestionFilters)", script)
        self.assertIn("No questions match these filters.", script)

        status, payload = self.request("POST", "/api/case/load")
        self.assertEqual(200, status)
        years = {}
        for question in payload["questions"]:
            year = question.get("source", {}).get("year")
            years[year] = years.get(year, 0) + 1
        self.assertEqual(4, years.get(2025))
        matched = [
            question["id"]
            for question in payload["questions"]
            if question.get("source", {}).get("year") == 2025
        ]
        self.assertEqual(
            ["DEMO_MATH_004", "DEMO_MATH_005", "DEMO_MATH_006", "DEMO_MATH_010"],
            matched,
        )
        self.assertNotIn(9999, years)

    def test_review_center_rows_are_keyboard_activatable(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/app.js")
        response = connection.getresponse()
        script = response.read().decode("utf-8")
        connection.close()
        self.assertIn("row.tabIndex = 0", script)
        self.assertIn('row.setAttribute("role", "button")', script)
        self.assertIn("Undo review for", script)
        self.assertIn("Mark ${question.id} reviewed", script)
        self.assertIn('event.key !== "Enter" && event.key !== " "', script)
        self.assertIn('event.target.closest("button")', script)
        self.assertIn("toggleQuestionReviewed(question.id);", script)

        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/styles.css")
        response = connection.getresponse()
        styles = response.read().decode("utf-8")
        connection.close()
        self.assertIn(".work-row[tabindex]:focus-visible", styles)
        self.assertIn("outline: 2px solid var(--blue)", styles)

    def test_search_empty_state_names_recovery_actions(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/")
        response = connection.getresponse()
        page = response.read().decode("utf-8")
        connection.close()
        self.assertEqual(200, response.status)
        self.assertIn('id="question-search" type="search"', page)
        self.assertIn('id="question-year"', page)
        self.assertIn('id="subject-filter"', page)
        self.assertIn('id="type-filter"', page)

        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("GET", "/app.js")
        response = connection.getresponse()
        script = response.read().decode("utf-8")
        connection.close()
        self.assertIn('className = "no-results"', script)
        self.assertIn("No questions match these filters.", script)
        self.assertIn("Clear the Search and Year boxes", script)
        self.assertIn("turn off the active Subject and Question type chips", script)

        status, info = self.request("GET", "/api/case")
        self.assertEqual(200, status)
        self.assertEqual(10, info["question_count"])

    def test_starts_empty_and_loads_synthetic_case_only_on_request(self):
        status, info = self.request("GET", "/api/case")
        self.assertEqual(200, status)
        self.assertEqual(10, info["question_count"])
        status, listing = self.request("GET", "/api/sets")
        self.assertEqual(200, status)
        self.assertEqual([], listing["sets"])
        status, payload = self.request("POST", "/api/case/load")
        self.assertEqual(200, status)
        self.assertEqual("synthetic-database-case", payload["id"])
        self.assertEqual("en", payload["language"])
        self.assertTrue(all(item["language"] == "en" for item in payload["questions"]))
        self.assertEqual(2023, payload["questions"][0]["source"]["year"])
        group_question = next(item for item in payload["questions"] if item["id"] == "DEMO_MATH_004")
        self.assertIn("table", [block["type"] for block in group_question["stem"]["blocks"]])
        status, listing = self.request("GET", "/api/sets")
        self.assertEqual(["synthetic-database-case"], [item["id"] for item in listing["sets"]])

    def test_put_fails_closed_when_url_id_does_not_match(self):
        status, body = self.request("PUT", "/api/sets/other-set", sample_payload())
        self.assertEqual(400, status)
        self.assertIn("does not match", body["error"])

    def test_non_loopback_bind_is_rejected(self):
        with self.assertRaises(ValueError):
            create_server(Path(self.temporary_directory.name), host="0.0.0.0", port=0)

    def test_cross_origin_mutation_is_rejected(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request(
            "POST",
            "/api/case/load",
            headers={"Origin": "http://example.com", "Sec-Fetch-Site": "cross-site"},
        )
        response = connection.getresponse()
        response.read()
        connection.close()
        self.assertEqual(403, response.status)
        self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))

    def test_preflight_does_not_grant_cross_origin_access(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        connection.request("OPTIONS", "/api/import", headers={"Origin": "http://example.com"})
        response = connection.getresponse()
        response.read()
        connection.close()
        self.assertEqual(204, response.status)
        self.assertIsNone(response.getheader("Access-Control-Allow-Origin"))
        self.assertIn("default-src 'self'", response.getheader("Content-Security-Policy"))
