"""Metadata and reproducibility checks. Requires no upstream checkout."""
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("phobos_inventory", ROOT / "scripts/inventory-phobos-stable.py")
inv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inv)

class InventoryTest(unittest.TestCase):
    def test_numeric_dispatch_namespace(self):
        fixture = """# page
## Script Actions
### `10000-10999` family
| *Action* | text |
| :--: | ---- |
| 10000 | foo |

## Trigger Actions
### `500` example
| *Argument* | meaning |
| 0 | foo |
## Trigger events
### `500-511` family
| *Event ID* | text |
| 500 | foo |
"""
        rows = inv.scan("AI-Scripting-and-Mapping.md", fixture)
        found = [item for r in rows for item in r.get("ids", [])]
        self.assertEqual(found, [("script",10000), ("trigger-action",500), ("trigger-event",500)])

    def test_no_code_examples_as_features(self):
        fixture = """# Main
## Feature
```ini
[TechnoType]
Setting=1
Setting=2
# Fake heading
```
## Bugfixes and miscellaneous
- Item
  - Explanation
"""
        rows = inv.scan("test.md", fixture)
        self.assertEqual([r['title'] for r in rows], ['Main','Feature','Bugfixes and miscellaneous'])
        self.assertEqual(rows[1]['declarations'], [('TechnoType','Setting')])
        self.assertEqual(rows[2]['bugLines'], [10])
        self.assertEqual([r['leaf'] for r in rows],[False,True,True])

    def test_source_mismatch_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            first = next(iter(inv.BLOBS))
            (Path(tmp)/first).write_text("different documentation version")
            with self.assertRaisesRegex(ValueError, "not the pinned blob"):
                inv.render(Path(tmp))

    def test_committed_inventory_and_evidence(self):
        data = (ROOT / "docs/mod-qualification/phobos-v0.4.0.2.jsonl").read_text().splitlines()
        manifest, *rows = map(json.loads, data)
        self.assertEqual(manifest["rev"], inv.REV)
        self.assertEqual(manifest["pages"], inv.BLOBS)
        self.assertEqual(len(rows), manifest['topics'])
        self.assertEqual(len(inv.TEST), sum('boundedTest' in r for r in rows))
        for row in rows:
            if 'boundedTest' in row:
                self.assertTrue((ROOT / row['boundedTest']).is_file())
        self.assertEqual(set(inv.BLOBS), {r['page'] for r in rows})
        self.assertEqual(len(rows), len({(r['page'],r['line']) for r in rows}))

if __name__ == "__main__":
    unittest.main()
