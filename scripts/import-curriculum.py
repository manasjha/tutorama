"""Validate the baseline or import it transactionally with psql."""
import argparse
import csv
import json
from pathlib import Path
import subprocess
import sys

HEADERS = ("topic_id board class subject topic_name display_order academic_year is_active "
           "source_id textbook_part_or_discipline source_sequence estimated_pages sizing page_count_basis").split()
GRADES = {str(grade) for grade in range(6, 11)}
BOARDS = {"CBSE", "ICSE"}


def read_bank(path):
    rows, ids, coverage, rejected = [], set(), set(), []
    with path.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if reader.fieldnames != HEADERS:
            raise ValueError("Unexpected Topics Bank headers")
        for row in reader:
            try:
                if set(row) != set(HEADERS) or any(
                    not value or not value.strip() for key, value in row.items()
                    if key != "textbook_part_or_discipline"
                ):
                    raise ValueError("missing or extra fields")
                if row["topic_id"] in ids:
                    raise ValueError("duplicate topic ID")
                if row["board"] not in BOARDS or row["class"] not in GRADES:
                    raise ValueError("unsupported board or grade")
                if row["academic_year"] != "2026-27" or row["is_active"] not in {"TRUE", "FALSE"}:
                    raise ValueError("invalid year or activation flag")
                if row["sizing"] not in {"Low", "Medium", "High"}:
                    raise ValueError("invalid sizing")
                for field in ("display_order", "source_sequence", "estimated_pages"):
                    if not row[field].isascii() or not row[field].isdigit() or not 0 < int(row[field]) < 2147483647:
                        raise ValueError(f"invalid {field}")
                ids.add(row["topic_id"])
                coverage.add((row["board"], row["class"]))
                rows.append(row)
            except ValueError as error:
                rejected.append(f"line {reader.line_num}: {error}")
    if len(rows) != 433 or coverage != {(board, grade) for board in BOARDS for grade in GRADES}:
        rejected.append("expected 433 unique topics across all ten combinations")
    print(json.dumps({"valid": len(rows), "active": sum(r["is_active"] == "TRUE" for r in rows),
                      "coverage": sorted(coverage), "rejections": rejected}), flush=True)
    if rejected:
        raise ValueError("Import rejected")
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv", type=Path, nargs="?", default=Path("curriculum/topics-bank-2026-27.csv"))
    parser.add_argument("--apply", action="store_true", help="write using standard libpq PG* settings")
    parser.add_argument("--activate", action="store_true", help="explicitly make this version current")
    args = parser.parse_args()
    if args.activate and not args.apply:
        parser.error("--activate requires --apply")
    rows = read_bank(args.csv)
    if args.apply:
        # Encode as hex so CSV content cannot become executable SQL.
        encoded = json.dumps(rows, ensure_ascii=False).encode().hex()
        sql = f"select * from public.import_topics_bank(convert_from(decode('{encoded}', 'hex'), 'UTF8')::jsonb, {str(args.activate).lower()});"
        subprocess.run(["psql", "-X", "-v", "ON_ERROR_STOP=1"], input=sql, text=True, check=True)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
