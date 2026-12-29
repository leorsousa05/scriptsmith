#!/usr/bin/env python3
# ---
# name: release-prep
# description: Set the new version in plugin.json and CHANGELOG, run tests and show the diff (no commit, tag or push)
# usage: release-prep.py <X.Y.Z>
# ---
import argparse, pathlib, re, subprocess, sys

# step[input]: Read the version | like 1.2.3
parser = argparse.ArgumentParser(description="Prepare a release without committing it")
parser.add_argument("version")
version = parser.parse_args().version

# step[read]: Check the project | before writing anything
# stop: not an X.Y.Z version
if not re.fullmatch(r"\d+\.\d+\.\d+", version):
    sys.exit(f"not a version: {version}")
root = pathlib.Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], text=True).strip())
# stop: the tag already exists
if subprocess.check_output(["git", "tag", "--list", f"v{version}"], cwd=root, text=True).strip():
    sys.exit(f"tag v{version} already exists")
manifest = root / ".claude-plugin" / "plugin.json"
changelog = root / "CHANGELOG.md"
new_manifest, found_version = re.subn(r'("version":\s*)"[^"]*"', rf'\g<1>"{version}"', manifest.read_text(), count=1)
new_changelog, found_heading = re.subn(r"^## Unreleased$", f"## {version}", changelog.read_text(), count=1, flags=re.M)
# stop: no version field or no Unreleased heading
if not (found_version and found_heading):
    sys.exit('need a "version" in plugin.json and a "## Unreleased" heading in CHANGELOG.md')

# step[process]: Write both files | version and heading
manifest.write_text(new_manifest)
changelog.write_text(new_changelog)

# step[output]: Test and show diff | commit is left to you
tests = subprocess.run(["bun", "test"], cwd=root)
subprocess.run(["git", "diff", "--", str(manifest), str(changelog)], cwd=root)
sys.exit(tests.returncode)
