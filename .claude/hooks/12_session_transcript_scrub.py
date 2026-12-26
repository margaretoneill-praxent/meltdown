#!/usr/bin/env python3
import sys as _pg_sys
from pathlib import Path as _pg_Path
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.py).
_pg_sys.path.insert(0, str(_pg_Path(__file__).parent / "lib"))
try:
    from dedup_guard import should_skip_duplicate as _pg_should_skip
except ImportError:
    def _pg_should_skip(*a, **kw): return False
if _pg_should_skip(__file__):
    _pg_sys.exit(0)
"""Hook 12 - Session Transcript Scrub
Reads transcript at SessionEnd, scrubs credentials and PII, writes back.
"""
import json
import os
import re
import sys
import time as _time
from pathlib import Path

# Emergency bypass
if os.environ.get('HOOK_EMERGENCY_BYPASS') == '1':
    sys.exit(0)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

sys.path.insert(0, str(Path(__file__).parent / 'lib'))
try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass

# ---------------------------------------------------------------------------
# Section name → short key mapping
# ---------------------------------------------------------------------------
_SECTION_MAP = {
    'Anthropic API keys': 'anthropic_key',
    'OpenAI API keys': 'openai_key',
    'AWS access keys': 'aws_access_key',
    'GitHub tokens': 'github_token',
    'Google API keys': 'google_api_key',
    'Stripe live keys': 'stripe_key',
    'Twilio': 'twilio_key',
    'Slack tokens': 'slack_token',
    'JWT tokens': 'jwt_token',
    'Generic DSN with password (database connection strings)': 'database_dsn',
    'Private key headers': 'private_key',
}


def _section_name_to_key(section_name: str) -> str:
    """Map a section comment text to a short redaction key."""
    for section_text, key in _SECTION_MAP.items():
        if section_text.lower() in section_name.lower():
            return key
    return 'credential'


def load_credential_patterns(patterns_file: str) -> list:
    """Load credential patterns from file. Returns list of (name, compiled_regex)."""
    patterns = []
    current_section_name = 'credential'
    try:
        with open(patterns_file, 'r', encoding='utf-8') as fh:
            for line in fh:
                line = line.rstrip('\n')
                stripped = line.strip()
                if stripped.startswith('#'):
                    # Update current section name (strip leading '# ')
                    section_text = stripped.lstrip('#').strip()
                    if section_text:
                        current_section_name = section_text
                elif stripped:
                    name = _section_name_to_key(current_section_name)
                    try:
                        patterns.append((name, re.compile(stripped)))
                    except re.error:
                        pass  # skip malformed patterns
    except OSError:
        pass  # patterns file missing — continue with PII only
    return patterns


# ---------------------------------------------------------------------------
# PII patterns
# ---------------------------------------------------------------------------
_PII_PATTERNS = [
    ('email', re.compile(r'[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}')),
    ('SSN',   re.compile(r'\b\d{3}-\d{2}-\d{4}\b')),
    ('phone', re.compile(r'\b(\+?1[\s\-.]?)?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}\b')),
    ('IBAN',  re.compile(r'\b[A-Z]{2}\d{2}[A-Z0-9]{4,30}\b')),
]


def scrub_content(content: str, patterns: list) -> tuple:
    """Apply all patterns to content; return (scrubbed_content, count_of_replacements)."""
    total = 0
    for name, pattern in patterns:
        replacement = f'[REDACTED:{name}]'
        new_content, n = pattern.subn(replacement, content)
        content = new_content
        total += n
    return content, total


# ---------------------------------------------------------------------------
# Transcript read with retry
# ---------------------------------------------------------------------------
# A handful of short retries absorbs a genuine sub-second race where Claude
# Code's own transcript-file write for this session hasn't landed on disk
# yet. Confirmed via live testing this is NOT the common case, though: a
# session that ends having recorded zero turns (e.g. started, read the
# startup hook output, exited immediately) never gets a transcript file
# created at all -- retrying cannot fix that, no matter how long the wait,
# and main() below treats that outcome (still not found after retries) as
# informational, not an error: no transcript means nothing to scrub, not a
# security problem. Only FileNotFoundError is retried here; any other
# OSError (permission denied, path is a directory, ...) can't be fixed by
# waiting, so it still fails on the first attempt exactly as before.
#
# SessionEnd hooks share a single 1.5-second budget across every SessionEnd
# hook in the project (see managed-settings.json's "timeout": 5 on this
# hook's own entry, which raises that shared budget to 5s to give this
# retry real room) -- but that override only reaches a project that has
# re-synced its committed settings.json. A project still on an older,
# un-timeout'd settings.json only has the bare default 1.5s for ALL of its
# SessionEnd hooks combined (this one plus 27_perf_report.sh). A first
# retry-loop version here used ~2.5s worst case and got the whole hook
# cancelled by Claude Code before it could even report its own error --
# worse than not retrying at all. Kept deliberately short and only escalated
# via config, not by growing this default, so a project without the config
# change still degrades safely instead of being cancelled outright.
_TRANSCRIPT_READ_RETRY_DELAYS = (0.1, 0.15, 0.25, 0.35)  # ~0.85s total


def read_transcript_with_retry(path, delays=_TRANSCRIPT_READ_RETRY_DELAYS):
    """Read `path`, retrying briefly on FileNotFoundError only. Raises the
    last FileNotFoundError if the file never appears, or immediately
    re-raises any other OSError without retrying."""
    last_exc = None
    for delay in (0.0,) + delays:
        if delay:
            _time.sleep(delay)
        try:
            with open(path, 'r', encoding='utf-8') as fh:
                return fh.read()
        except FileNotFoundError as exc:
            last_exc = exc
            continue
    raise last_exc


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------
def main():
    _hook_start = _time.time()
    try:
        data = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError) as exc:
        print(f"ERROR [Hook 12 - Transcript Scrub]: Failed to parse stdin: {exc}", file=sys.stderr)
        _record_timing("12_session_transcript_scrub.py", "SessionEnd", "SessionEnd", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    event = data.get('hook_event_name', 'SessionEnd')
    if event != 'SessionEnd':
        _record_timing("12_session_transcript_scrub.py", event, "SessionEnd", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    transcript_path = data.get('transcript_path', '')

    # Load patterns
    _plugin_root = os.environ.get("CLAUDE_PLUGIN_ROOT", os.path.join(SCRIPT_DIR, ".."))
    patterns_file = os.path.join(_plugin_root, 'config', 'credential_patterns.txt')
    patterns = load_credential_patterns(patterns_file)
    patterns.extend(_PII_PATTERNS)

    # Read transcript (with a brief retry on a not-yet-created file --
    # see read_transcript_with_retry() above)
    try:
        content = read_transcript_with_retry(transcript_path)
    except FileNotFoundError:
        # No transcript was ever created for this session -- most commonly
        # a session that recorded zero turns before ending (started, read
        # hook output, exited). Nothing was written, so there is nothing to
        # scrub and no security exposure; this is not an error condition,
        # just informational, so it doesn't need investigating every time
        # someone starts and quickly exits a session.
        print(
            f"INFO [Hook 12 - Transcript Scrub]: no transcript found at "
            f"'{transcript_path}' (likely a session with no recorded turns) "
            f"-- nothing to scrub",
            file=sys.stderr,
        )
        _record_timing("12_session_transcript_scrub.py", event, "SessionEnd", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)
    except OSError as exc:
        # Any other read failure (permission denied, path is a directory,
        # etc.) is a real problem worth surfacing -- unlike a missing file,
        # these mean something is actually wrong with an existing path.
        print(
            f"ERROR [Hook 12 - Transcript Scrub]: Cannot read transcript '{transcript_path}': {exc}",
            file=sys.stderr,
        )
        _record_timing("12_session_transcript_scrub.py", event, "SessionEnd", (_time.time() - _hook_start) * 1000, True, str(exc))
        sys.exit(2)

    # Scrub
    scrubbed, n_redacted = scrub_content(content, patterns)

    # Write back
    try:
        with open(transcript_path, 'w', encoding='utf-8') as fh:
            fh.write(scrubbed)
    except OSError as exc:
        print(
            f"ERROR [Hook 12 - Transcript Scrub]: Cannot write transcript '{transcript_path}': {exc}",
            file=sys.stderr,
        )
        _record_timing("12_session_transcript_scrub.py", event, "SessionEnd", (_time.time() - _hook_start) * 1000, True, str(exc))
        sys.exit(2)

    print(
        f"INFO [Hook 12 - Transcript Scrub]: {n_redacted} values redacted from transcript {transcript_path}",
        file=sys.stderr,
    )
    _record_timing("12_session_transcript_scrub.py", event, "SessionEnd", (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)


if __name__ == '__main__':
    main()
