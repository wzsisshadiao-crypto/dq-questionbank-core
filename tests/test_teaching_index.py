import shutil
import subprocess
import unittest
from pathlib import Path


class TeachingIndexTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which("node"), "Node.js is required")
    def test_groups_and_membership(self):
        script = Path(__file__).parent / "js" / "test_teaching_index.js"
        result = subprocess.run(["node", str(script)], capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
