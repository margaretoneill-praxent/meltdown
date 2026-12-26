import fc from "fast-check";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSchedule } from "../src/schedule.js";
import type { EngineInput } from "../src/types.js";
import { validEngineInput } from "./helpers/arbitraries.js";

const NUM_RUNS = 100;

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value as object)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
  }
  return value;
}

describe("Property 12: engine purity (Req 8.16)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("repeated invocations on equal inputs return deeply equal results (Req 8.16)", () => {
    // **Validates: Requirements 8.16**
    fc.assert(
      fc.property(validEngineInput, (input) => {
        const first = buildSchedule({ ...input });
        const second = buildSchedule({ ...input });
        expect(second).toEqual(first);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("does not mutate a deeply frozen input (Req 8.16)", () => {
    // **Validates: Requirements 8.16**
    fc.assert(
      fc.property(validEngineInput, (input) => {
        const snapshot: EngineInput = { ...input };
        const frozen = deepFreeze({ ...input });
        const result = buildSchedule(frozen);
        expect(result).toEqual(buildSchedule({ ...snapshot }));
        expect(frozen).toEqual(snapshot);
      }),
      { numRuns: NUM_RUNS },
    );
  });

  it("results are independent of the system clock (Req 8.16)", () => {
    // **Validates: Requirements 8.16**
    fc.assert(
      fc.property(validEngineInput, (input) => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date("1999-01-01T00:00:00Z"));
        const early = buildSchedule({ ...input });
        vi.setSystemTime(new Date("2087-12-31T23:59:59Z"));
        const late = buildSchedule({ ...input });
        vi.useRealTimers();
        expect(late).toEqual(early);
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
