"""Praxent Guard - plugin/committed dedup guard (Python).

A project can have this hook active two ways at once: auto-registered by
the plugin itself (${CLAUDE_PLUGIN_ROOT}/hooks/...) and wired again by a
committed .claude/settings.json (the /praxent-guard:init workflow tells
engineers to commit hooks AND keep the plugin installed, so both are the
normal, expected state). Without this guard, every hook would run twice
on every matching event.

Call should_skip_duplicate(__file__) first thing. If it returns True,
this is the plugin's own auto-registered copy AND a committed copy of
the same file exists in this project AND that committed copy is
byte-identical to this one - so the committed copy is genuinely the same
enforcement logic, and this one can skip without weakening protection.

Skipping is deliberately gated on the file CONTENT matching, not just the
name existing at the expected path. A name-only check would mean anyone
who can write into $CLAUDE_PROJECT_DIR/.claude/hooks/ could silently
disable this hook everywhere: drop a neutered stub with the right
filename, and the plugin's own real copy would defer to it and skip
itself too, leaving nothing actually enforcing. Requiring the content to
match means a tampered or stale committed copy is simply *not* treated
as a duplicate - the plugin's real copy keeps running normally,
restoring the defense-in-depth this dedup mechanism would otherwise trade
away. See tests/suites/test_00c_dedup_guard.sh for the case this closes.

Usage:
    sys.path.insert(0, str(Path(__file__).parent / 'lib'))
    try:
        from dedup_guard import should_skip_duplicate
    except ImportError:
        def should_skip_duplicate(*a, **kw): return False

    if should_skip_duplicate(__file__):
        sys.exit(0)
"""
import hashlib
import os
from pathlib import Path


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def should_skip_duplicate(hook_file: str) -> bool:
    """True only if this hook is running from the plugin's own hooks/
    directory, a same-named committed copy exists at
    $CLAUDE_PROJECT_DIR/.claude/hooks/, AND that committed copy's content
    is byte-identical to this file. Any uncertainty (missing env vars,
    unreadable paths, a hash mismatch, an unreadable committed file)
    resolves to False, so the hook runs normally rather than silently
    skipping a security check. Never raises.
    """
    try:
        plugin_root = os.environ.get("CLAUDE_PLUGIN_ROOT")
        project_dir = os.environ.get("CLAUDE_PROJECT_DIR")
        if not plugin_root or not project_dir:
            return False

        hook_path = Path(hook_file).resolve()
        plugin_hooks_dir = (Path(plugin_root) / "hooks").resolve()

        if hook_path.parent != plugin_hooks_dir:
            return False  # not running from the plugin's own copy

        committed_copy = Path(project_dir) / ".claude" / "hooks" / hook_path.name
        if not committed_copy.is_file():
            return False

        # Content must match exactly. A tampered, stale, or otherwise
        # divergent committed copy is not a "duplicate" of this file for
        # dedup purposes - it's a different, unverified script, and this
        # (trusted, plugin-shipped) copy must keep enforcing rather than
        # defer to it.
        return _sha256_file(hook_path) == _sha256_file(committed_copy)
    except Exception:
        return False
