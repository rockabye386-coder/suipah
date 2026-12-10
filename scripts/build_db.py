"""Build the KoiLloyds SQLite snapshot from the bundled PHOIBLE 2.0 release."""
import argparse
import csv
import gzip
import hashlib
import io
import json
import sqlite3
import tempfile
import unicodedata
from contextlib import closing
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"
SOURCE_HASH = "cc19b7a15b7614f6c10d359cb62fbbf8692da46aef53feb1de09a561e336b618"

SCHEMA = """
PRAGMA user_version = 1;
PRAGMA foreign_keys = ON;
CREATE TABLE inventories (
    id INTEGER PRIMARY KEY,
    language TEXT NOT NULL,
    dialect TEXT,
    glottocode TEXT,
    iso TEXT,
    source TEXT NOT NULL,
    search TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE segments (
    id TEXT PRIMARY KEY,
    glyph TEXT NOT NULL,
    class TEXT NOT NULL CHECK (class IN ('consonant', 'vowel', 'tone')),
    features TEXT NOT NULL,
    frequency INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE observations (
    inventory_id INTEGER NOT NULL REFERENCES inventories(id),
    segment_id TEXT NOT NULL REFERENCES segments(id),
    allophones TEXT,
    marginal INTEGER CHECK (marginal IN (0, 1))
);
CREATE INDEX by_inventory ON observations (inventory_id, segment_id);
CREATE INDEX by_segment ON observations (segment_id, inventory_id);
CREATE INDEX inventory_language ON inventories (language COLLATE NOCASE, id);
CREATE INDEX segment_order ON segments (frequency DESC, glyph, id);
"""

def optional(value):
    return None if value in ("", "NA") else value

def fold(value):
    return "".join(c for c in unicodedata.normalize("NFD", value.lower())
                   if not unicodedata.category(c).startswith("M"))

def build(destination):
    with gzip.open(DATA / "phoible-2.0.csv.gz", "rb") as compressed:
        data = compressed.read()
    if hashlib.sha256(data).hexdigest() != SOURCE_HASH:
        raise ValueError("PHOIBLE input does not match the pinned release checksum")
    inventories, segments, observations = {}, {}, []
    reader = csv.DictReader(io.StringIO(data.decode("utf-8"), newline=""))
    for row in reader:
        inventory_id = int(row["InventoryID"])
        segment_id = row["GlyphID"]
        language, source = row["LanguageName"], row["Source"]
        glottocode, iso, dialect = map(optional, (row["Glottocode"], row["ISO6393"], row["SpecificDialect"]))
        inventories.setdefault(inventory_id, (inventory_id, language, dialect, glottocode, iso, source,
                               fold(" ".join(filter(None, (language, dialect, glottocode, iso))))))
        if segment_id not in segments:
            features = {k: row[k] for k in reader.fieldnames[11:]}
            segments[segment_id] = (segment_id, row["Phoneme"], row["SegmentClass"],
                                    json.dumps(features, separators=(",", ":")))
        observations.append((inventory_id, segment_id, optional(row["Allophones"]),
                             {"TRUE": 1, "FALSE": 0, "NA": None}[row["Marginal"]]))
    destination.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=destination.parent, suffix=".sqlite", delete=False) as tmp:
        temporary = Path(tmp.name)
    try:
        with closing(sqlite3.connect(temporary)) as db, db:
            db.executescript(SCHEMA)
            db.executemany("INSERT INTO inventories (id, language, dialect, glottocode, iso, source, search) VALUES (?, ?, ?, ?, ?, ?, ?)", inventories.values())
            db.executemany("INSERT INTO segments (id, glyph, class, features) VALUES (?, ?, ?, ?)", segments.values())
            db.executemany("INSERT INTO observations VALUES (?, ?, ?, ?)", observations)
            db.execute("UPDATE inventories SET size = (SELECT count(DISTINCT segment_id) FROM observations WHERE inventory_id = inventories.id)")
            db.execute("UPDATE segments SET frequency = (SELECT count(DISTINCT inventory_id) FROM observations WHERE segment_id = segments.id)")
            if db.execute("PRAGMA integrity_check").fetchone() != ("ok",) or db.execute("PRAGMA foreign_key_check").fetchone():
                raise ValueError("Generated SQLite database failed integrity checks")
        temporary.chmod(0o644)
        temporary.replace(destination)
    finally:
        temporary.unlink(missing_ok=True)
    print(f"Built {destination}: {len(inventories):,} inventories, {len(segments):,} segments, {len(observations):,} observations")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=DATA / "koilloyds.sqlite")
    build(parser.parse_args().output)
