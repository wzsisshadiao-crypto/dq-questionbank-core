"""Build an optional local SQLite case from the public synthetic JSON fixture."""

import argparse
from pathlib import Path

from dq_questionbank_local.case_database import build_case_database

ROOT = Path(__file__).resolve().parents[1]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="New local SQLite file outside the checkout.")
    args = parser.parse_args()
    if args.output.exists() or args.output.resolve().is_relative_to(ROOT):
        parser.error("Choose a new output path outside the source checkout.")
    build_case_database(
        ROOT / "src" / "dq_questionbank_local" / "data" / "synthetic-case-source.json",
        args.output,
    )
