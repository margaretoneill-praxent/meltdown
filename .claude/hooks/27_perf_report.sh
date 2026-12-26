#!/usr/bin/env bash
# Praxent Guard dedup: skip if the plugin auto-registered this hook AND a
# committed copy also exists in this project (see lib/dedup_guard.sh).
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/dedup_guard.sh" 2>/dev/null && skip_if_duplicate "${BASH_SOURCE[0]}" && exit 0
# Hook 27 - Performance Report
# Event: SessionEnd — reads perf.jsonl and writes human-readable summary.
# Always exits 0 (never blocks).

set -euo pipefail

if [ "${HOOK_EMERGENCY_BYPASS:-}" = "1" ]; then
  exit 0
fi

PROJECT_DIR="${CLAUDE_PROJECT_DIR:-$(pwd)}"
PERF_FILE="$PROJECT_DIR/.claude/logs/perf.jsonl"
LOG_DIR="$PROJECT_DIR/.claude/logs"
STARTUP_FILE="$PROJECT_DIR/.claude/logs/startup.jsonl"

if [ ! -f "$PERF_FILE" ]; then
  echo "No performance data recorded this session."
  exit 0
fi

mkdir -p "$LOG_DIR" 2>/dev/null || true

python3 << 'PYEOF'
import json, os, sys
from pathlib import Path
from datetime import datetime, timezone, timedelta

project_dir = os.environ.get("CLAUDE_PROJECT_DIR", ".")
perf_file = Path(project_dir) / ".claude" / "logs" / "perf.jsonl"
log_dir = Path(project_dir) / ".claude" / "logs"
startup_file = log_dir / "startup.jsonl"

# Determine session start time (entries in last 8h if startup.jsonl unavailable)
session_start_ts = None
if startup_file.exists():
    try:
        with open(startup_file) as f:
            lines = [l.strip() for l in f if l.strip()]
        if lines:
            last = json.loads(lines[-1])
            session_start_ts = last.get("ts")
    except Exception:
        pass

cutoff = None
if session_start_ts:
    try:
        cutoff = datetime.strptime(session_start_ts, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except Exception:
        pass
if cutoff is None:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=8)

# Load entries
entries = []
try:
    with open(perf_file) as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                e = json.loads(line)
                ts_str = e.get("ts", "")
                try:
                    ts = datetime.strptime(ts_str, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
                    if ts >= cutoff:
                        entries.append(e)
                except Exception:
                    entries.append(e)
            except Exception:
                pass
except Exception as ex:
    print(f"No performance data recorded this session. ({ex})")
    sys.exit(0)

if not entries:
    print("No performance data recorded this session.")
    sys.exit(0)

total_calls = len(entries)
total_blocked = sum(1 for e in entries if e.get("blocked", False))
total_ms = sum(e.get("duration_ms", 0) for e in entries)

# Per-hook stats
from collections import defaultdict
hook_durations = defaultdict(list)
for e in entries:
    hook_durations[e.get("hook", "unknown")].append(e.get("duration_ms", 0))

def percentile(data, p):
    if not data:
        return 0
    sd = sorted(data)
    idx = max(0, int(len(sd) * p / 100) - 1 if p == 100 else int(len(sd) * p / 100))
    return sd[min(idx, len(sd)-1)]

rows = []
for hook, durations in sorted(hook_durations.items()):
    p50 = percentile(durations, 50)
    p95 = percentile(durations, 95)
    p99 = percentile(durations, 99)
    rows.append((hook, p50, p95, p99, len(durations)))

# Sort by p99 descending
rows.sort(key=lambda r: r[3], reverse=True)

# Slowest individual calls
all_calls = [(e.get("duration_ms", 0), e.get("hook","?"), e.get("event","?")) for e in entries]
all_calls.sort(reverse=True)
slowest = all_calls[:3]

# Bottlenecks
bottlenecks = [r[0] for r in rows if r[3] > 200]

now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

lines = []
lines.append("=" * 60)
lines.append("Praxent Guard — Session Performance Report")
lines.append(now)
lines.append("=" * 60)
lines.append("")
lines.append(f"Total hook calls    : {total_calls}")
lines.append(f"Total hooks blocked : {total_blocked}")
total_s = total_ms / 1000
lines.append(f"Total overhead      : {total_ms:,.0f}ms ({total_s:.1f}s)")
lines.append("")
lines.append("Per-hook breakdown (P50 / P95 / P99 / calls):")

# Table
col_w = max(len(r[0]) for r in rows) + 2 if rows else 30
col_w = max(col_w, 28)
hdr = f"{'Hook':<{col_w}} {'P50':>6} {'P95':>6} {'P99':>6} {'Calls':>6}"
lines.append(hdr)
lines.append("-" * len(hdr))
for hook, p50, p95, p99, calls in rows:
    lines.append(f"{hook:<{col_w}} {p50:>5.0f}ms {p95:>5.0f}ms {p99:>5.0f}ms {calls:>6}")

lines.append("")
lines.append("Slowest 3 calls:")
for ms, hook, event in slowest:
    lines.append(f"  {hook:<40} {ms:>6.0f}ms  {event}")

lines.append("")
lines.append("Verdict:")
under_100 = [r[0] for r in rows if r[3] <= 100]
if under_100:
    lines.append(f"  - Within acceptable range (<100ms P99): {', '.join(under_100)}")
if bottlenecks:
    lines.append(f"  - Potential bottleneck (P99 >200ms): {', '.join(bottlenecks)}")
else:
    lines.append("  - No bottlenecks detected.")
lines.append("=" * 60)

report = "\n".join(lines)
print(report)

# Append to log file
report_file = log_dir / "perf_report.log"
try:
    with open(report_file, "a") as f:
        f.write(report + "\n\n")
except Exception:
    pass

PYEOF

exit 0
