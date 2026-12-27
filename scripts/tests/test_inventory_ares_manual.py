"""Check the published audit's integrity offline, without downloading game files."""
import csv
import json
import unittest
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / 'docs/mod-qualification/ares-3.0'


class AresManualEvidence(unittest.TestCase):
    def test_baselines_and_rows_agree_with_summary(self):
        summary = json.loads((DATA / 'summary.json').read_text())
        evidence = json.loads((DATA / 'evidence.json').read_text())
        self.assertEqual(summary['docs_commit'], evidence['manual'])
        self.assertEqual(summary['engine_baseline_commit'], evidence['engine_baseline'])
        with (DATA / 'pages.tsv').open(encoding='utf-8', newline='') as f:
            pages = list(csv.DictReader(f, delimiter='\t'))
        with (DATA / 'scoped_keys.tsv').open(encoding='utf-8', newline='') as f:
            keys = list(csv.DictReader(f, delimiter='\t'))
        by_path = {row['path']: row for row in pages}
        self.assertEqual(len(pages), len(by_path))
        self.assertEqual(len(pages), summary['pages'])
        self.assertEqual(len(keys), summary['scoped_candidate_occurrences'])
        self.assertEqual(sum(int(p['candidate_rows']) for p in pages), len(keys))
        ids = {item['id'] for item in evidence['evidence']}
        self.assertEqual(ids, set(summary['evidence_ids']))
        for row in pages:
            self.assertRegex(row['source_sha256'], r'^[0-9a-f]{64}$')
        for row in keys:
            self.assertIn(row['page'], by_path)
            self.assertGreaterEqual(int(row['source_line']), 1)
            self.assertTrue(row['scope'] and row['key'])
            self.assertTrue(row['evidence_ids'] == '-' or set(row['evidence_ids'].split(',')) <= ids)
