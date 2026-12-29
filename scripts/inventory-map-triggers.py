#!/usr/bin/env python3
"""Aggregate loose RA2/YR map trigger IDs without exporting map contents.

This is a structural inventory, not an INI preprocessor or a compatibility test.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import sys

EXTENSIONS = {'.map', '.mpr', '.yrm'}
INTEGER = re.compile(r'^[+-]?\d+$')


def integer(value):
    value = value.strip()
    if not INTEGER.fullmatch(value):
        raise ValueError('expected integer')
    return int(value)


def record_ids(raw, section):
    fields = raw.split(',')
    count = integer(fields.pop(0))
    if count < 0:
        raise ValueError('negative count')
    ids = []
    for _ in range(count):
        if section == 'actions':
            if len(fields) < 8:
                raise ValueError('truncated action')
            ids.append(integer(fields[0]))
            del fields[:8]
        else:
            if len(fields) < 2:
                raise ValueError('truncated event header')
            event_id, parameter_count = integer(fields[0]), integer(fields[1])
            # Match TriggerReader's current layout: two values for count 2,
            # otherwise one. The meaning and validity of other counts is unknown.
            length = 2 + (2 if parameter_count == 2 else 1)
            if len(fields) < length:
                raise ValueError('truncated event')
            ids.append(event_id)
            del fields[:length]
    if any(field.strip() for field in fields):
        raise ValueError('extra fields')
    return ids


def scan_text(text, totals):
    section = None
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith(';'):
            continue
        if line.startswith('[') and ']' in line:
            section = line[1:line.index(']')].strip().lower()
            continue
        if section not in ('events', 'actions') or '=' not in line:
            continue
        _, value = line.split('=', 1)
        value = value.split(';', 1)[0].strip()
        totals[section + '_records'] += 1
        try:
            ids = record_ids(value, section)
        except ValueError:
            totals[section + '_malformed_records'] += 1
            continue
        totals[section + '_ids'].update(ids)


def scan(root):
    totals = {'files_scanned': 0, 'files_unreadable': 0,
              'events_records': 0, 'events_malformed_records': 0, 'events_ids': Counter(),
              'actions_records': 0, 'actions_malformed_records': 0, 'actions_ids': Counter()}
    def on_error(_error):
        totals['files_unreadable'] += 1
    import os
    for directory, dirs, files in os.walk(root, followlinks=False, onerror=on_error):
        dirs[:] = [d for d in dirs if not Path(directory, d).is_symlink()]
        for name in files:
            path = Path(directory, name)
            if path.suffix.lower() not in EXTENSIONS or path.is_symlink():
                continue
            try:
                # Latin-1 is a lossless byte-to-character mapping for legacy INI.
                text = path.read_bytes().decode('latin-1')
            except OSError:
                totals['files_unreadable'] += 1
                continue
            totals['files_scanned'] += 1
            scan_text(text, totals)
    for section in ('events', 'actions'):
        counts = totals[section + '_ids']
        totals[section + '_ids'] = {str(k): counts[k] for k in sorted(counts)}
    return totals


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path, help='local directory containing loose map files')
    args = parser.parse_args()
    if not args.directory.is_dir():
        parser.error('directory must exist')
    result = scan(args.directory)
    print(json.dumps({'format_version': 1, 'scope': 'loose maps only', **result}, indent=2))
    return 1 if result['files_unreadable'] else 0


if __name__ == '__main__':
    sys.exit(main())
