import importlib.util
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('inventory', Path(__file__).parents[1] / 'inventory-map-triggers.py')
inventory = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inventory)


class MapInventoryTests(unittest.TestCase):
    def test_counts_records_without_exposing_contents(self):
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, 'secret.map').write_text('''[Events]
secret=2,13,0,42,19,2,ABC,7
[Actions]
secret=2,13,1,2,3,4,5,6,7,99,1,2,3,4,5,6,7
broken=1,13,1
''')
            result = inventory.scan(directory)
            self.assertEqual(result['events_ids'], {'13': 1, '19': 1})
            self.assertEqual(result['actions_ids'], {'13': 1, '99': 1})
            self.assertEqual(result['actions_malformed_records'], 1)
            self.assertNotIn('secret', repr(result))

    def test_malformed_record_is_not_partially_counted(self):
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, 'x.yrm').write_text('[Events]\nx=2,13,0,3,19,2,only-one\n')
            result = inventory.scan(directory)
            self.assertEqual(result['events_ids'], {})
            self.assertEqual(result['events_malformed_records'], 1)

    def test_ignores_unrelated_files_and_symlinks(self):
        with tempfile.TemporaryDirectory() as directory:
            p = Path(directory)
            (p / 'x.txt').write_text('[Events]\nx=1,13,0,1\n')
            (p / 'x.map').symlink_to(p / 'x.txt')
            self.assertEqual(inventory.scan(directory)['files_scanned'], 0)


if __name__ == '__main__':
    unittest.main()
