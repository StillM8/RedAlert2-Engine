#!/usr/bin/env python3
"""Index public documentation, not implementations. Takes a local Phobos/docs tree."""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

REV = "ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c"
BLOBS = {
    "AI-Scripting-and-Mapping.md": "78d2a9bc0de57b8ff312e052f1866b8d3a241d33",
    "Fixed-or-Improved-Logics.md": "392776409120b6c952c2a9ba079239a38f5151af",
    "General-Info.md": "5b1dc16cde9281d33cfb60f55720c5f7d9f2819d",
    "Miscellanous.md": "4ad6e955877b4bc4993c7b98e6b2967b53b6efbf",
    "New-or-Enhanced-Logics.md": "c0b4e8c7a34b79621f288b17776155687d9309bf",
    "User-Interface.md": "740ad7922ee5fd2596fbcab08922e097fc881122",
}
TEST = {
    ("AI-Scripting-and-Mapping.md", "`604-605` Checking if a specific Techno enters in a cell"): "PhobosCellMission",
    ("AI-Scripting-and-Mapping.md", "`600` The shield of the attached object is broken"): "PhobosShieldMission",
    ("New-or-Enhanced-Logics.md", "Shields"): "PhobosShield",
    ("New-or-Enhanced-Logics.md", "Attached Effects"): "PhobosInnateEffects",
    ("New-or-Enhanced-Logics.md", "Build area customizations"): "PhobosBuildArea",
    ("Miscellanous.md", "Include files"): "PhobosIniInclude",
    ("Miscellanous.md", "Section inheritance"): "PhobosIniInheritance",
    ("AI-Scripting-and-Mapping.md", "`501` Edit Variable"): "PhobosIntegerMission",
    ("AI-Scripting-and-Mapping.md", "`502` Generate random number"): "PhobosRandomMission",
    ("AI-Scripting-and-Mapping.md", "`503` Print variable value"): "PhobosRandomMission",
    ("AI-Scripting-and-Mapping.md", "`504` Binary Operation"): "PhobosIntegerMission",
    ("AI-Scripting-and-Mapping.md", "`500-511` Variable comparation"): "PhobosIntegerMission",
    ("AI-Scripting-and-Mapping.md", "`512-523` Variable comparation with local variable"): "PhobosIntegerMission",
    ("AI-Scripting-and-Mapping.md", "`524-535` Variable comparation with global variable"): "PhobosIntegerMission",
    ("AI-Scripting-and-Mapping.md", "`601-602` House owns/doesn't own Techno Type"): "PhobosHouseOwnership",
    ("Miscellanous.md", "Semantic locomotor aliases"): "PhobosLocomotorAlias",
    ("User-Interface.md", "Cameo Sorting"): "PhobosCameoPriority",
    ("New-or-Enhanced-Logics.md", "Customizable OpenTopped properties"): "PhobosTransportOverrides",
}
# Each list stores references to the upstream line, never the original prose.
NAMESPACE = {"Script Actions": "script", "Trigger Actions": "trigger-action", "Trigger events": "trigger-event"}
HEADING = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
SECTION = re.compile(r"^\s*\[([^\]]+)\]\s*(?:;.*)?$")
ASSIGN = re.compile(r"^\s*([A-Za-z_$][\w.<>$:%-]*)\s*=")
DIRECT_ID = re.compile(r"^`(\d+)`")
ITEM_ID = re.compile(r"^- `(\d+)`:")
TAB_ID = re.compile(r"^\|\s*(\d+)\s*\|")
RUNTIME = Path("redalert2/src/test/compatibility")

def scan(page, contents):
    result, stack = [], []
    fence, sample_section, numeric_table = None, "", False
    for n, line in enumerate(contents.splitlines(), 1):
        if line.startswith("```"):
            fence = line.strip()[3:] if fence is None else None
            sample_section, numeric_table = "", False
            continue
        if fence is not None:
            if fence == "ini" and result:
                sec = SECTION.match(line)
                if sec:
                    sample_section = sec[1]
                match = ASSIGN.match(line)
                if match and match[1] not in {"ID", "x"}:
                    result[-1]["declarations"].add((sample_section, match[1]))
            continue
        heading = HEADING.match(line)
        if heading:
            depth, title = len(heading[1]), heading[2]
            while stack and stack[-1][0] >= depth:
                stack.pop()
            cur = {"page": page, "line": n, "depth": depth, "title": title, "leaf": True,
                   "declarations": set(), "ids": set(), "bugLines": []}
            if stack:
                stack[-1][1]["leaf"] = False
            stack.append((depth, cur))
            result.append(cur)
            numeric_table = False
        if not result:
            continue
        cur = result[-1]
        namespace = next((NAMESPACE[s["title"]] for _, s in stack if s["title"] in NAMESPACE), None)
        if namespace and page == "AI-Scripting-and-Mapping.md":
            # Distinguish real dispatch tables from e.g. operand/house-index tables.
            if not line.startswith("|"):
                numeric_table = False
            elif line.startswith("| *") or line.startswith("| **"):
                label = line.split("|")[1].strip(" *").lower()
                numeric_table = label in {"action", "event", "event id"}
            match = DIRECT_ID.match(cur["title"]) if heading else ITEM_ID.match(line)
            if not match and numeric_table:
                match = TAB_ID.match(line)
            if match:
                cur["ids"].add((namespace, int(match[1])))
        if (("bugfixes and" in cur["title"].lower() or cur["title"] == "Fixes / interactions with other extensions")
                and line.startswith("- ")):
            cur["bugLines"].append(n)
        if test := TEST.get((page, cur["title"])):
            cur["boundedTest"] = str(RUNTIME / (test + ".test.ts"))
    for record in result:
        record["declarations"] = sorted(record["declarations"])
        record["ids"] = sorted(record["ids"])
        for key in ("ids", "declarations", "bugLines"):
            if not record[key]:
                del record[key]
    return result

def render(docs):
    rows = []
    for name, expected in BLOBS.items():
        data = (docs / name).read_bytes()
        if hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest() != expected:
            raise ValueError(f"{name}: not the pinned blob ({REV})")
        rows.extend(scan(name, data.decode("utf-8")))
    manifest = {"schema": 1, "version": "v0.4.0.2", "rev": REV, "pages": BLOBS,
                "source": f"https://github.com/Phobos-developers/Phobos/blob/{REV}/docs/",
                "topics": len(rows), "leaves": sum(r["leaf"] for r in rows),
                "distinctSampleKeys": len({k for r in rows for _, k in r.get("declarations", [])}),
                "explicitNamespacedIDs": len({tuple(i) for r in rows for i in r.get("ids", [])}),
                "bugfixBulletReferences": sum(len(r.get("bugLines", [])) for r in rows)}
    return "\n".join(json.dumps(row, ensure_ascii=True, separators=(",", ":")) for row in [manifest, *rows]) + "\n"

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("docs", type=Path)
    args = parser.parse_args()
    try:
        sys.stdout.write(render(args.docs))
    except (OSError, ValueError) as exc:
        parser.exit(1, str(exc) + "\n")

if __name__ == "__main__":
    main()
