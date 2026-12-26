#!/usr/bin/env python3
# DEPRECATED: replaced by plugin/hooks/lib/timer.py and
# plugin/hooks/27_perf_report.sh
# This file is kept for reference only and is no longer wired.
"""
session_overhead_report.py — Praxent Guard session timing report.
Reads a completed timing state JSON file and prints a structured report.
Usage: python3 session_overhead_report.py <timing_state_file>
"""
import json
import os
import sys
from statistics import mean, median

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))


def load_timing_config():
    config_path = os.path.join(SCRIPT_DIR, "..", "config", "timing_config.json")
    try:
        with open(config_path, "r") as f:
            return json.load(f)
    except Exception:
        return {}


def percentile(data, p):
    """Compute p-th percentile of a sorted or unsorted list."""
    if not data:
        return 0.0
    sorted_data = sorted(data)
    n = len(sorted_data)
    idx = (p / 100) * (n - 1)
    lower = int(idx)
    upper = lower + 1
    if upper >= n:
        return float(sorted_data[-1])
    frac = idx - lower
    return sorted_data[lower] + frac * (sorted_data[upper] - sorted_data[lower])


def fmt(val, decimals=1):
    if val is None:
        return "n/a"
    return f"{val:.{decimals}f}"


def main():
    if len(sys.argv) < 2:
        print("Usage: session_overhead_report.py <timing_state_file>")
        sys.exit(0)

    state_path = sys.argv[1]

    try:
        with open(state_path, "r") as f:
            state = json.load(f)
    except FileNotFoundError:
        print(f"ERROR: Timing state file not found: {state_path}")
        sys.exit(0)
    except Exception as e:
        print(f"ERROR: Could not parse timing state file: {e}")
        sys.exit(0)

    events = state.get("events", [])
    session_start = state.get("session_start", 0)

    # Only events with duration_ms populated
    completed = [ev for ev in events if ev.get("duration_ms") is not None]

    config = load_timing_config()
    thresholds = config.get("thresholds_ms", {})

    # -------------------------------------------------------------------------
    # SECTION 1 — Per-Event-Type Summary
    # -------------------------------------------------------------------------
    print("=" * 70)
    print("SECTION 1 — Per-Event-Type Summary")
    print("=" * 70)
    print(f"{'Event Type':<30} {'Count':>6} {'Mean ms':>9} {'P50 ms':>9} {'P95 ms':>9} {'Max ms':>9}")
    print("-" * 70)

    # Group by event_type + tool_name
    groups = {}
    for ev in completed:
        et = ev.get("event_type", "")
        tn = ev.get("tool_name") or ""
        key = f"{et}/{tn}" if tn else et
        groups.setdefault(key, []).append(ev["duration_ms"])

    group_stats = {}
    for key, durations in sorted(groups.items()):
        count = len(durations)
        m = mean(durations)
        p50 = median(durations)
        p95 = percentile(durations, 95)
        mx = max(durations)
        group_stats[key] = {"count": count, "mean": m, "p50": p50, "p95": p95, "max": mx}
        print(f"{key:<30} {count:>6} {m:>9.1f} {p50:>9.1f} {p95:>9.1f} {mx:>9.1f}")

    # -------------------------------------------------------------------------
    # SECTION 2 — Developer Experience Impact
    # -------------------------------------------------------------------------
    print()
    print("=" * 70)
    print("DEVELOPER EXPERIENCE IMPACT")
    print("=" * 70)

    total_ms = sum(ev["duration_ms"] for ev in completed) if completed else 0.0
    total_s = total_ms / 1000.0
    print(f"Total hook overhead this session: {total_ms:.1f}ms ({total_s:.3f}s)")

    prompt_durations = [ev["duration_ms"] for ev in completed if ev.get("event_type") == "UserPromptSubmit"]
    if prompt_durations:
        print(f"Average wait per prompt:          {mean(prompt_durations):.1f}ms")
    else:
        print("Average wait per prompt:          n/a")

    bash_pre_durations = [
        ev["duration_ms"] for ev in completed
        if ev.get("event_type") == "PreToolUse" and ev.get("tool_name") == "Bash"
    ]
    if bash_pre_durations:
        print(f"Average wait per Bash command:    {mean(bash_pre_durations):.1f}ms")
    else:
        print("Average wait per Bash command:    n/a")

    write_pre_durations = [
        ev["duration_ms"] for ev in completed
        if ev.get("event_type") == "PreToolUse" and ev.get("tool_name") == "Write"
    ]
    if write_pre_durations:
        print(f"Average wait per file write:      {mean(write_pre_durations):.1f}ms")
    else:
        print("Average wait per file write:      n/a")

    # Session duration: max hooks_end_ts - session_start
    end_timestamps = [ev.get("hooks_end_ts") for ev in completed if ev.get("hooks_end_ts") is not None]
    if end_timestamps:
        max_end_ts = max(end_timestamps)
        session_duration_ms = (max_end_ts - session_start) * 1000 if session_start else None
    else:
        session_duration_ms = None

    if session_duration_ms and session_duration_ms > 0:
        session_duration_min = session_duration_ms / 60000.0
        overhead_pct = (total_ms / session_duration_ms) * 100
        print(f"Session duration:                 {session_duration_min:.2f} minutes")
        print(f"Hook overhead % of session:       {overhead_pct:.2f}%")
    else:
        print("Session duration:                 n/a")
        print("Hook overhead % of session:       n/a")

    # -------------------------------------------------------------------------
    # SECTION 3 — Slowest Operations (top 5)
    # -------------------------------------------------------------------------
    print()
    print("=" * 70)
    print("SECTION 3 — Slowest Operations (Top 5)")
    print("=" * 70)
    if completed:
        sorted_events = sorted(completed, key=lambda e: e.get("duration_ms", 0), reverse=True)
        print(f"{'#':<4} {'Event Type':<20} {'Tool':<15} {'Duration ms':>12} {'Preview':<30}")
        print("-" * 70)
        for i, ev in enumerate(sorted_events[:5], 1):
            et = ev.get("event_type", "")
            tn = ev.get("tool_name") or ""
            dm = ev.get("duration_ms", 0)
            preview = (ev.get("command_preview") or "")[:30]
            print(f"{i:<4} {et:<20} {tn:<15} {dm:>12.1f} {preview:<30}")
    else:
        print("No completed events.")

    # -------------------------------------------------------------------------
    # SECTION 4 — Threshold Violations
    # -------------------------------------------------------------------------
    print()
    print("=" * 70)
    print("SECTION 4 — Threshold Violations")
    print("=" * 70)
    violations = []
    for ev in completed:
        et = ev.get("event_type", "")
        tn = ev.get("tool_name") or ""
        dm = ev.get("duration_ms", 0)
        threshold_key = f"{et}_{tn}" if tn else et
        threshold = thresholds.get(threshold_key) or thresholds.get(et)
        if threshold is not None and dm > threshold:
            violations.append((et, tn, dm, threshold))

    if violations:
        print(f"{'Event Type':<20} {'Tool':<15} {'Duration ms':>12} {'Threshold ms':>13}")
        print("-" * 65)
        for et, tn, dm, thr in violations:
            print(f"{et:<20} {tn:<15} {dm:>12.1f} {thr:>13}")
    else:
        print("No threshold violations detected.")

    # -------------------------------------------------------------------------
    # SECTION 5 — Performance Verdict
    # -------------------------------------------------------------------------
    print()
    print("=" * 70)
    print("SECTION 5 — Performance Verdict")
    print("=" * 70)
    issues = []
    for key, stats in group_stats.items():
        if stats["p95"] > 500:
            issues.append(f"PERFORMANCE ISSUE: {key} P95 is {stats['p95']:.1f}ms")

    if issues:
        for issue in issues:
            print(issue)
    else:
        print("PERFORMANCE: All thresholds met. Runtime overhead is within acceptable range.")

    sys.exit(0)


if __name__ == "__main__":
    main()
