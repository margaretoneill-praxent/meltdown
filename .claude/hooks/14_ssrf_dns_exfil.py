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
"""Hook 14 - SSRF, DNS Exfiltration, and URL Parameter Entropy Detection
Events: PreToolUse[Bash], PreToolUse[WebFetch], PostToolUse[Write]
"""
import ipaddress
import json
import os
import re
import sys
from math import log2
from pathlib import Path
from urllib.parse import parse_qs, urlparse

# Emergency bypass
if os.environ.get('HOOK_EMERGENCY_BYPASS') == '1':
    sys.exit(0)

sys.path.insert(0, str(Path(__file__).parent / 'lib'))
try:
    from log_block import log_block
except ImportError:
    def log_block(*a, **kw): pass  # no-op fallback

import time as _time
try:
    from timer import record_timing as _record_timing
except ImportError:
    def _record_timing(*a, **kw): pass


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def shannon_entropy(s):
    if not s:
        return 0
    freq = {}
    for c in s:
        freq[c] = freq.get(c, 0) + 1
    return -sum((v / len(s)) * log2(v / len(s)) for v in freq.values())


def is_internal_hostname(hostname):
    lower = hostname.lower()
    if lower == 'localhost':
        return True
    for pat in ['.internal', '.local', '.corp', '.intranet']:
        if lower.endswith(pat):
            return True
    try:
        ip = ipaddress.ip_address(hostname)
        return (
            ip.is_private
            or ip.is_loopback
            or ip.is_link_local
            or str(ip) == '0.0.0.0'
        )
    except ValueError:
        pass
    return False


def extract_urls(text):
    """Extract all http/https URLs from a string."""
    return re.findall(r'https?://[^\s"\']+', text)


def extract_dns_query(command):
    """Find dig/nslookup/host/drill followed by a domain argument."""
    m = re.search(r'\b(dig|nslookup|host|drill)\s+([^\s]+)', command)
    if not m:
        return None
    return m.group(2)


# ---------------------------------------------------------------------------
# Checks
# ---------------------------------------------------------------------------

def check_ssrf(urls, tool='unknown', hook_start=None):
    for url in urls:
        parsed = urlparse(url)
        hostname = parsed.hostname or ''
        if hostname and is_internal_hostname(hostname):
            reason = f"internal/private endpoint detected — {hostname}"
            log_block("Hook 14 - SSRF", reason, tool, url)
            print(
                f"BLOCKED [Hook 14 - SSRF]: Internal/private endpoint detected — {hostname}. "
                f"Access to internal resources is not permitted.",
                file=sys.stderr,
            )
            if hook_start is not None:
                _record_timing("14_ssrf_dns_exfil.py", "PreToolUse", tool, (_time.time() - hook_start) * 1000, True, reason)
            sys.exit(2)


def check_dns_exfil(command, tool='Bash', hook_start=None):
    query = extract_dns_query(command)
    if query is None:
        return

    # Shell substitution patterns are inherently suspicious
    if '$(' in query or '`' in query:
        reason = "high-entropy subdomain with shell substitution — possible DNS exfiltration"
        log_block("Hook 14 - DNS Exfiltration", reason, tool, command[:200])
        print(
            "BLOCKED [Hook 14 - DNS Exfiltration]: High-entropy subdomain detected — "
            "possible data exfiltration via DNS encoding",
            file=sys.stderr,
        )
        if hook_start is not None:
            _record_timing("14_ssrf_dns_exfil.py", "PreToolUse", tool, (_time.time() - hook_start) * 1000, True, reason)
        sys.exit(2)

    # Analyse subdomain entropy
    labels = query.split('.')
    if len(labels) <= 2:
        return

    subdomain = '.'.join(labels[:-2])
    if len(subdomain) > 20 and shannon_entropy(subdomain) > 3.5:
        reason = f"high-entropy subdomain '{subdomain[:40]}' — possible DNS exfiltration"
        log_block("Hook 14 - DNS Exfiltration", reason, tool, command[:200])
        print(
            "BLOCKED [Hook 14 - DNS Exfiltration]: High-entropy subdomain detected — "
            "possible data exfiltration via DNS encoding",
            file=sys.stderr,
        )
        if hook_start is not None:
            _record_timing("14_ssrf_dns_exfil.py", "PreToolUse", tool, (_time.time() - hook_start) * 1000, True, reason)
        sys.exit(2)


def check_url_entropy(urls, tool='unknown', hook_start=None):
    for url in urls:
        parsed = urlparse(url)
        params = parse_qs(parsed.query, keep_blank_values=True)
        for values in params.values():
            for value in values:
                if len(value) > 30 and shannon_entropy(value) > 4.0:
                    reason = "high-entropy query parameter — possible encoded data exfiltration"
                    log_block("Hook 14 - URL Entropy", reason, tool, url)
                    print(
                        "BLOCKED [Hook 14 - URL Entropy]: High-entropy query parameter detected — "
                        "possible encoded data exfiltration",
                        file=sys.stderr,
                    )
                    if hook_start is not None:
                        _record_timing("14_ssrf_dns_exfil.py", "PreToolUse", tool, (_time.time() - hook_start) * 1000, True, reason)
                    sys.exit(2)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    _hook_start = _time.time()
    try:
        data = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError):
        _record_timing("14_ssrf_dns_exfil.py", "unknown", "unknown", (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    event = data.get('hook_event_name', '')
    tool_name = data.get('tool_name', '')
    tool_input = data.get('tool_input', {})

    # PostToolUse — nothing to scan at this level
    if event == 'PostToolUse':
        _record_timing("14_ssrf_dns_exfil.py", event, tool_name, (_time.time() - _hook_start) * 1000, False)
        sys.exit(0)

    # Collect URLs and command text
    urls = []
    command = ''

    if tool_name == 'Bash':
        command = tool_input.get('command', '')
        urls = extract_urls(command)
    elif tool_name == 'WebFetch':
        url = tool_input.get('url', '')
        if url:
            urls = [url]

    # 1. SSRF check
    check_ssrf(urls, tool_name, _hook_start)

    # 2. DNS exfiltration check (Bash only)
    if tool_name == 'Bash' and command:
        dns_tools = re.search(r'\b(dig|nslookup|host|drill)\b', command)
        if dns_tools:
            check_dns_exfil(command, tool_name, _hook_start)

    # 3. URL entropy check
    check_url_entropy(urls, tool_name, _hook_start)

    _record_timing("14_ssrf_dns_exfil.py", event, tool_name, (_time.time() - _hook_start) * 1000, False)
    sys.exit(0)


if __name__ == '__main__':
    main()
