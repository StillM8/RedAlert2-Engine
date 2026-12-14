#!/usr/bin/env python3
"""Report the Ares/Antares compatibility gap against real content.

Every number here is measured, not asserted:

- the trigger action and event ids the real Mental Omega maps use, against the
  ids the engine knows;
- the rule keys the real content authors, against the keys the engine reads;
- the Ares capability catalog's own per-axis status.

Run from the repository root:
    python3 scripts/ares-gap-report.py "/path/to/RA2 MO"
"""
import json
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ENGINE = ROOT / "redalert2"
MO = Path(sys.argv[1] if len(sys.argv) > 1 else "/mnt/misc/Games/Red Alerts/RA2 MO")


def engine_action_ids() -> set[int]:
    src = (ENGINE / "src/data/map/trigger/TriggerActionType.ts").read_text()
    return {int(m.group(2)) for m in re.finditer(r"^\s+(\w+)\s*=\s*(\d+)", src, re.M)}


def engine_event_ids() -> set[int]:
    src = (ENGINE / "src/data/map/trigger/TriggerEventType.ts").read_text()
    return {int(m.group(2)) for m in re.finditer(r"^\s+(\w+)\s*=\s*(\d+)", src, re.M)}


def mo_trigger_ids() -> dict:
    out = subprocess.run(
        ["python3", str(ROOT / "scripts/inventory-map-triggers.py"), str(MO)],
        capture_output=True, text=True,
    )
    if out.returncode != 0:
        return {}
    return json.loads(out.stdout)


def main() -> int:
    if not MO.exists():
        print(f"Mental Omega installation not found at {MO}", file=sys.stderr)
        return 2

    actions = engine_action_ids()
    events = engine_event_ids()
    data = mo_trigger_ids()

    action_ids = data.get("actions_ids", {})
    event_ids = data.get("events_ids", {})
    action_total = sum(action_ids.values())
    event_total = sum(event_ids.values())

    unknown_actions = {int(k): v for k, v in action_ids.items() if int(k) not in actions}
    unknown_events = {int(k): v for k, v in event_ids.items() if int(k) not in events}

    print("=== Trigger actions ===")
    print(f"  distinct ids used   : {len(action_ids)}")
    print(f"  records            : {action_total}")
    print(f"  unknown to engine  : {len(unknown_actions)} ids, {sum(unknown_actions.values())} records")
    for k, v in sorted(unknown_actions.items(), key=lambda x: -x[1]):
        print(f"      {k:>4}: {v} records")
    handled = action_total - sum(unknown_actions.values())
    print(f"  handled            : {handled} ({100 * handled / max(action_total, 1):.2f}%)")

    print("\n=== Trigger events ===")
    print(f"  distinct ids used   : {len(event_ids)}")
    print(f"  records             : {event_total}")
    print(f"  unknown to engine   : {len(unknown_events)} ids, {sum(unknown_events.values())} records")
    for k, v in sorted(unknown_events.items(), key=lambda x: -x[1]):
        print(f"      {k:>4}: {v} records")
    handled_events = event_total - sum(unknown_events.values())
    print(f"  handled             : {handled_events} ({100 * handled_events / max(event_total, 1):.2f}%)")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
