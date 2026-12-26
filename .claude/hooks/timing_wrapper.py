#!/usr/bin/env python3
# DEPRECATED: replaced by plugin/hooks/lib/timer.py and
# plugin/hooks/27_perf_report.sh
# This file is kept for reference only and is no longer wired.
"""
timing_wrapper.py — Praxent Guard timing hook.
MODE 1 (START): fires on PreToolUse, UserPromptSubmit, SessionStart
MODE 2 (STOP):  fires on PostToolUse, SessionEnd
CRITICAL: Must NEVER exit with code 2. All errors silently swallowed.
"""
import json
import os
import sys
import time

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

START_EVENTS = {"PreToolUse", "UserPromptSubmit", "SessionStart"}
STOP_EVENTS = {"PostToolUse", "SessionEnd"}


def load_timing_config():
    _plugin_root = os.environ.get("CLAUDE_PLUGIN_ROOT", os.path.join(SCRIPT_DIR, ".."))
    config_path = os.path.join(_plugin_root, "config", "timing_config.json")
    try:
        with open(config_path, "r") as f:
            return json.load(f)
    except Exception:
        return {}


def get_timing_state_path(session_id):
    return f"/tmp/praxent_timing_{session_id}.json"


def load_state(path):
    try:
        with open(path, "r") as f:
            return json.load(f)
    except Exception:
        return None


def save_state(path, state):
    try:
        with open(path, "w") as f:
            json.dump(state, f)
    except Exception:
        pass


def get_project_dir():
    proj = os.environ.get("CLAUDE_PROJECT_DIR")
    if proj:
        return proj
    # hooks/../.. = project root
    return os.path.dirname(os.path.dirname(SCRIPT_DIR))


def append_perf_log(config, event):
    try:
        perf_log_rel = config.get("perf_log_path", ".claude/logs/perf.jsonl")
        project_dir = get_project_dir()
        perf_log_path = os.path.join(project_dir, perf_log_rel)
        os.makedirs(os.path.dirname(perf_log_path), exist_ok=True)
        with open(perf_log_path, "a") as f:
            f.write(json.dumps(event) + "\n")
    except Exception:
        pass


def mode_start(data):
    hook_event = data.get("hook_event_name", "")
    session_id = data.get("session_id", "unknown")
    tool_name = data.get("tool_name")
    tool_use_id = data.get("tool_use_id", "")

    tool_input = data.get("tool_input", {}) or {}
    if hook_event == "UserPromptSubmit":
        command_preview = "prompt"
    elif hook_event == "SessionStart":
        command_preview = "session"
    else:
        raw = tool_input.get("command") or tool_input.get("file_path") or ""
        command_preview = str(raw)[:60]

    state_path = get_timing_state_path(session_id)
    state = load_state(state_path)
    if state is None:
        state = {
            "session_id": session_id,
            "session_start": time.time(),
            "events": [],
        }

    event = {
        "event_type": hook_event,
        "tool_name": tool_name,
        "tool_use_id": tool_use_id,
        "hooks_start_ts": time.time(),
        "hooks_end_ts": None,
        "duration_ms": None,
        "command_preview": command_preview,
    }
    state["events"].append(event)
    save_state(state_path, state)


def mode_stop(data):
    hook_event = data.get("hook_event_name", "")
    session_id = data.get("session_id", "unknown")
    tool_use_id = data.get("tool_use_id", "")

    state_path = get_timing_state_path(session_id)
    state = load_state(state_path)
    if state is None:
        return

    # For SessionEnd there may be no tool_use_id to match; match last open event
    matched = None
    if tool_use_id:
        for ev in state["events"]:
            if ev.get("tool_use_id") == tool_use_id and ev.get("hooks_end_ts") is None:
                matched = ev
                break
    if matched is None:
        # Try to find an open event for this event type (SessionEnd case)
        for ev in reversed(state["events"]):
            if ev.get("event_type") == hook_event and ev.get("hooks_end_ts") is None:
                matched = ev
                break

    if matched is None:
        # Nothing to close; save and continue
        save_state(state_path, state)
        if hook_event == "SessionEnd":
            _handle_session_end(state, state_path)
        return

    end_ts = time.time()
    matched["hooks_end_ts"] = end_ts
    matched["duration_ms"] = (end_ts - matched["hooks_start_ts"]) * 1000

    config = load_timing_config()

    # Append to perf log (best-effort)
    append_perf_log(config, matched)

    save_state(state_path, state)

    # Check threshold
    thresholds = config.get("thresholds_ms", {})
    event_type = matched.get("event_type", "")
    tool_name = matched.get("tool_name") or ""
    duration_ms = matched["duration_ms"]

    threshold_key = f"{event_type}_{tool_name}" if tool_name else event_type
    threshold = thresholds.get(threshold_key) or thresholds.get(event_type)

    if threshold is not None and duration_ms > threshold and config.get("slow_hook_alert", False):
        sys.stderr.write(
            f"SLOW HOOK CHAIN: {event_type} on {tool_name} took {duration_ms:.1f}ms (threshold: {threshold}ms)\n"
        )

    if hook_event == "SessionEnd":
        _handle_session_end(state, state_path, config)


def _handle_session_end(state, state_path, config=None):
    if config is None:
        config = load_timing_config()
    if config.get("report_on_session_end", False):
        try:
            import subprocess
            report_script = os.path.join(SCRIPT_DIR, "session_overhead_report.py")
            result = subprocess.run(
                ["python3", report_script, state_path],
                capture_output=True,
                text=True,
            )
            if result.stdout:
                sys.stderr.write(result.stdout)
            if result.stderr:
                sys.stderr.write(result.stderr)
        except Exception:
            pass
    # Delete timing state file
    try:
        os.remove(state_path)
    except Exception:
        pass


def main():
    try:
        raw = sys.stdin.read()
        data = json.loads(raw)
    except Exception:
        sys.exit(0)

    try:
        hook_event = data.get("hook_event_name", "")
        if hook_event in START_EVENTS:
            mode_start(data)
        elif hook_event in STOP_EVENTS:
            mode_stop(data)
    except Exception:
        pass

    sys.exit(0)


if __name__ == "__main__":
    main()
