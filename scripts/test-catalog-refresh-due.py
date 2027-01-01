import hashlib
import json
import runpy
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

module = runpy.run_path(str(Path(__file__).with_name('catalog-refresh-due.py')))
refresh_due = module['refresh_due']


class RefreshDueTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.now = datetime(2026, 11, 25, 19, tzinfo=timezone.utc)
        for shop in module['REQUIRED_SHOPS']:
            self.write(shop, self.now - timedelta(hours=5, minutes=59))

    def write(self, shop, stamp):
        path = self.root / 'data' / shop / 'manifest.json'
        path.parent.mkdir(parents=True, exist_ok=True)
        payload = b'test data part'
        (path.parent / 'catalog-00.json.gz').write_bytes(payload)
        path.write_text(json.dumps({'fetchedAt': stamp.isoformat(), 'files': [
            {'file': 'catalog-00.json.gz', 'sha256': hashlib.sha256(payload).hexdigest()}]}))

    def due(self, event='schedule'):
        return refresh_due(self.root, event, self.now)[0]

    def test_fresh_schedule_skips_but_manual_and_push_refresh(self):
        self.assertFalse(self.due())
        self.assertTrue(self.due('workflow_dispatch'))
        self.assertTrue(self.due('push'))

    def test_six_hour_boundary_and_stale_other_shop_refresh(self):
        self.write('expert', self.now - timedelta(hours=6))
        self.assertTrue(self.due())

    def test_missing_required_manifest_repairs_instead_of_skipping(self):
        for shop in module['REQUIRED_SHOPS']:
            with self.subTest(shop=shop):
                (self.root / 'data' / shop / 'manifest.json').unlink()
                self.assertTrue(self.due())
                self.write(shop, self.now)

    def test_missing_or_corrupted_part_requires_refresh(self):
        path = self.root / 'data' / 'audioshop' / 'catalog-00.json.gz'
        path.unlink()
        self.assertTrue(self.due())
        self.write('audioshop', self.now)
        path.write_bytes(b'corrupted')
        self.assertTrue(self.due())

    def test_registry_matches_both_importers(self):
        awin = runpy.run_path(str(Path(__file__).with_name('update-shop-catalogs.py')))['SHOPS']
        trade = runpy.run_path(str(Path(__file__).with_name('update-tradetracker-catalogs.py')))['SHOPS']
        self.assertEqual(set(module['REQUIRED_SHOPS']), set(awin) | set(trade))

    def test_publish_removes_only_unreferenced_generated_segments(self):
        publish = runpy.run_path(str(Path(__file__).with_name('publish-shop-catalogs.py')))
        tracked = ['data/coolblue/catalog-00.json.gz', 'data/coolblue/catalog-17.json.gz',
                   'data/expert/catalog-09.json.gz', 'data/expert/manifest.json',
                   'data/unknown/catalog-03.json.gz', 'data/expert/catalog-backup.json.gz',
                   'assets/logo.svg']
        expected = ['data/coolblue/catalog-00.json.gz', 'data/expert/manifest.json']
        self.assertEqual(publish['obsolete_parts'](tracked, expected),
                         ['data/coolblue/catalog-17.json.gz', 'data/expert/catalog-09.json.gz'])

    def test_partial_refresh_is_detected(self):
        check = module['incomplete_refreshes']
        for shop in module['REQUIRED_SHOPS']:
            self.write(shop, self.now)
        self.assertEqual(check(self.root, self.now.isoformat()), [])
        self.write('hobo', self.now - timedelta(hours=7))
        (self.root / 'data' / 'expert' / 'manifest.json').unlink()
        self.assertEqual(check(self.root, self.now.isoformat()), ['expert', 'hobo'])

    def test_invalid_and_future_timestamps_do_not_skip_repairs(self):
        path = self.root / 'data' / 'acer' / 'manifest.json'
        for content in ('{', '{}', '{"fetchedAt": null}',
                        '{"fetchedAt": "2026-11-25T18:00:00"}'):
            path.write_text(content)
            self.assertTrue(self.due())
        self.write('acer', self.now + timedelta(hours=1))
        self.assertTrue(self.due())

    def test_offset_timestamp_compared_in_utc(self):
        self.write('acer', datetime(2026, 11, 25, 15, tzinfo=timezone(timedelta(hours=2))))
        self.assertTrue(self.due())


if __name__ == '__main__':
    unittest.main()
