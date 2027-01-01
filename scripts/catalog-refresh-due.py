"""Decide whether scheduled catalog work is due; manual/push runs stay unconditional."""
import argparse
import hashlib
import json
import re
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from catalog_registry import SHOP_IDS

REQUIRED_SHOPS = SHOP_IDS


def refresh_due(root, event, now):
    if event != 'schedule':
        return True, 'Manual or source-change run'
    paths = [root / 'data' / shop / 'manifest.json' for shop in REQUIRED_SHOPS]
    for path in sorted(paths):
        try:
            manifest = json.loads(path.read_text())
            stamp = manifest['fetchedAt']
            fetched = datetime.fromisoformat(stamp.replace('Z', '+00:00'))
            if fetched.tzinfo is None:
                raise ValueError('Timestamp must have a timezone')
            age = now - fetched
            parts = manifest['files']
            if not isinstance(parts, list) or not parts:
                raise ValueError('Missing catalog parts')
            names = set()
            for part in parts:
                name = part['file']
                if not re.fullmatch(r'catalog-\d{2}\.json\.gz', name) or name in names:
                    raise ValueError('Invalid catalog part name')
                names.add(name)
                if hashlib.sha256((path.parent / name).read_bytes()).hexdigest() != part['sha256']:
                    raise ValueError('Catalog part checksum mismatch')
        except (OSError, ValueError, KeyError, TypeError, AttributeError):
            return True, f'{path.parent.name}: missing or invalid catalog manifest, timestamp or data part'
        if age >= timedelta(hours=6) or age < -timedelta(minutes=5):
            return True, f'{path.parent.name}: refresh needed'
    return False, f'All {len(REQUIRED_SHOPS)} catalogues are less than six hours old and their parts match their checksums'


def incomplete_refreshes(root, expected_stamp):
    """Identify feeds that retained their previous validated data in this run."""
    incomplete = []
    for shop in REQUIRED_SHOPS:
        try:
            stamp = json.loads((root / 'data' / shop / 'manifest.json').read_text())['fetchedAt']
        except (OSError, ValueError, KeyError, TypeError):
            stamp = None
        if stamp != expected_stamp:
            incomplete.append(shop)
    return incomplete


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--github-output', type=Path)
    parser.add_argument('--check-refresh-stamp', action='store_true')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    if args.check_refresh_stamp:
        expected = os.environ.get('KOOPHELDER_CATALOG_STAMP')
        if not expected:
            parser.error('KOOPHELDER_CATALOG_STAMP is required')
        incomplete = incomplete_refreshes(root, expected)
        if incomplete:
            print('Partial refresh: previous validated data retained for ' + ', '.join(incomplete))
            print('Fresh validated data may already be published; the next scheduled check retries stale feeds.')
            raise SystemExit(1)
        print(f'All {len(REQUIRED_SHOPS)} catalogues refreshed in this run.')
        return
    due, reason = refresh_due(root,
                              os.environ.get('GITHUB_EVENT_NAME', ''),
                              datetime.now(timezone.utc))
    value = str(due).lower()
    print(f'Refresh due: {value}. {reason}')
    if args.github_output:
        with args.github_output.open('a') as output:
            output.write(f'due={value}\n')


if __name__ == '__main__':
    main()
