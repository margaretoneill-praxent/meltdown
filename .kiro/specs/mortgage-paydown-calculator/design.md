# Design Document

## Overview

Meltdown is a client-only single-page React application built as an npm-workspaces repository with four packages: a CSS design-tokens library, a pure amortization engine, a Storybook-backed shared component library, and the app itself. All money is integer pennies and all rates are integers scaled by ten thousand, so every dollar figure the app displays is derived from exact integer arithmetic with round-half-up cents, matching how US servicers build amortization schedules. The engine is a pure function with no clock or network access; the app layer supplies a reference month and year (defaulting to the current month) for calendar payoff dates.

Phase 2 (multi-debt snowball/avalanche planning, biweekly payment option) is out of scope; the engine package boundary is chosen so it can serve that phase later without changes to its existing API.

### Key Decisions

- **Workspace layout over a single package.** Separate `tokens`, `engine`, `ui`, and `app` workspaces keep the build order enforceable: tokens and engine ship with green tests before `ui`, and `ui` ships with green tests and stories before the app screens consume them (Requirements 4.1, 4.6).
- **Total monthly payment as the primary input.** The user enters the full amount they pay each month; the app derives P&I as Total Monthly Payment minus Escrow minus PMI before passing it to the engine. Field labels explicitly name all components so users who have been thinking in total payment aren't misled (Requirements 2.2, 2.10, 8.2).
- **Integer-only money.** Balances, payments, PMI, escrow, extra principal, lump sums, and results are integer pennies (`number`, safe below 2^53). Interest uses BigInt intermediate products: `interestPennies = roundHalfUp(balance * rateTenThousandths / 12 / 10000)` computed as an exact BigInt division with half-up remainder handling, so no floating point ever touches a dollar amount (Requirements 5.5, 6.4, 8.1–8.5).
- **Engine purity.** The engine takes one input object and returns one result object; dates come from the supplied reference month/year, never from `Date.now()` inside the engine (Requirement 8.16). The app layer owns the "default to current month" rule (Requirement 2.9).
- **Mascot and chart are first-class UI.** The Yeti Mascot and the Payoff Chart are always-rendered components in the `ui` package. The chart includes an accessible summary data table alongside the visual (Requirements 3.5, 3.6, 4.2).
- **PMI termination logic.** The engine derives the PMI cutoff as the earlier of: (a) the first baseline-scheduled month at or below 78% of Original Home Value, (b) the midpoint of Loan Term Months. If neither is provided, PMI runs for the life of the schedule. The app separately computes the PMI Request Date (80% of Original Home Value) and displays it in results when eligible (Requirements 8.7–8.9, 8.13, 11.1).
- **Mobile-first responsive layout.** The tokens library defines breakpoint custom properties; the layout uses fluid, mobile-first CSS with a single-column base that expands to multi-column at wider viewpoints. No JS breakpoint detection is used (Requirements 3.8, 3.9).
- **localStorage graceful degradation.** The persistence module wraps every read and write in try/catch; if the browser rejects storage (private mode, quota), the app continues silently (Requirement 1.5).
- **Zero-percent rate.** The engine accepts rateTenThousandths = 0 as valid; every month's interest is zero and payments reduce principal by the full P&I amount (Requirement 8.18, 6.5).
- **Steering files as the process home.** Spec-first change flow, tests-first authorship, commit message conventions, the React code review checklist applied by the pre-commit gate, the approved package list, canonical scripts, and the Repository Safeguards policy live in `.kiro/steering/*.md` and are in context for every coding turn (Requirements 16.3, 16.4).

## Architecture

```mermaid
flowchart TD
  subgraph App Layer
    SI[Shared Inputs Panel\nstate + PII scrub + localStorage]
    TS[Tabbed Tool Switcher]
    EP[Extra Principal Tool]
    LS[Lump Sum Tool]
    CB[Calculate Button]
    RES[Result Display\nInterest Saved · PMI Avoided\nFewer Payments · Payoff Date\nPMI Request Date · aria-live]
    CHT[Payoff Chart + Data Table]
    MAS[Yeti Mascot]
    DISC[Disclaimer Footer]
  end
  subgraph Packages
    ENG[engine\npure amortization · PMI cutoff\nPMI request date · result derivation]
    UI[ui\nshared component library · Storybook]
    TOK[tokens\nwinter CSS custom properties\nbreakpoints · spacing · palette]
  end
  SI --> TS
  TS --> EP
  TS --> LS
  EP --> CB
  LS --> CB
  CB --> ENG
  ENG --> RES
  ENG --> CHT
  RES --> MAS
  UI --> SI
  UI --> TS
  UI --> EP
  UI --> LS
  UI --> CB
  UI --> RES
  UI --> CHT
  UI --> MAS
  TOK --> UI
  TOK --> SI
  TOK --> RES
```

The app holds shared mortgage inputs in one state store above the tabs; each tab tool receives those shared inputs plus its own tool amount. Both tab amounts persist independently across tab switches (Requirement 2.7). Calculate invokes the engine with derived P&I, the shared inputs, and the active tool's amount, then renders the returned result into the aria-live region (Requirements 3.10, 9.4, 9.5). Invalid or missing inputs render the warning instead of a result.

## Components and Interfaces

### Workspace layout

```
/                      root package.json (workspaces, canonical scripts, husky)
  tokens/             winter.css (palette, spacing, breakpoints) + tokens.test
  engine/             src/{schedule,pmi,results}.ts + unit & property tests
  ui/                 src/{MoneyInput,PercentInput,MonthYearPicker,
                         TabbedToolSwitcher,ErrorList,CalculateButton,
                         YetiMascot,PayoffChart}.tsx
                     + .storybook/ + stories/ + Vitest/RTL tests
  app/                Vite SPA: SharedInputsPanel, tools, ResultDisplay,
                     PayoffChartWrapper, DisclaimerFooter,
                     persistence + PII scrub layer
  public/             favicon-32.png, favicon-180.png, site.webmanifest,
                     yeti-og.svg
  scripts/            spec-conformance pre-merge check
  README.md
  .kiro/hooks/        collaboration-log hooks + five Repository Safeguards
  .kiro/steering/     working agreements, React code review checklist,
                     package list, safeguards policy
```

### Engine interface (TypeScript)

```ts
interface EngineInput {
  balancePennies: number; // > 0, remaining principal
  piPaymentPennies: number; // derived P&I: total - escrow - pmi
  rateTenThousandths: number; // 0 for zero-percent loans; e.g. 51250 = 5.125%
  escrowPennies?: number; // cost only; never reduces balance
  pmiPennies?: number; // included until PMI cutoff month
  originalHomeValuePennies?: number; // enables 78% and 80% cutoff rules
  loanTermMonths?: number; // used for HPA midpoint termination only
  extraPrincipalPennies?: number; // recurring, applied every month
  lumpSumPennies?: number; // one-time, applied at next payment
  referenceMonth: number; // 1-12, supplied by app layer
  referenceYear: number;
}

type EngineResult =
  | {
      ok: true;
      schedule: Row[];
      monthsScheduled: number;
      interestSavedPennies: number;
      pmiAvoidedPennies: number; // 0 when no PMI or no earlier cutoff
      fewerPayments: number;
      payoffMonth: number;
      payoffYear: number;
      pmiAutoTerminationMonth?: number;
      pmiAutoTerminationYear?: number;
      pmiRequestMonth?: number;
      pmiRequestYear?: number;
    }
  | { ok: false; error: "INSUFFICIENT_PAYMENT" | "NO_PAYOFF" };

interface Row {
  monthIndex: number; // 1-based
  calendarMonth: number;
  calendarYear: number;
  startBalancePennies: number;
  interestPennies: number;
  principalPennies: number;
  pmiPennies: number;
  escrowPennies: number;
  endBalancePennies: number;
}
```

Row invariants: `interestPennies + principalPennies ≤ piPaymentPennies + extraPrincipalPennies (+ lumpSumPennies on its single row)`, `endBalancePennies = startBalancePennies − principalPennies`, the final row's payment closes exactly at zero, and rows stop at zero balance.

**PMI request date computation**: the engine scans the baseline schedule for the first row where `endBalancePennies ≤ originalHomeValuePennies * 0.80` and returns that row's calendar month/year as `pmiRequestMonth/pmiRequestYear`. It is returned only when `originalHomeValuePennies` is supplied and the current balance exceeds 80% of that value.

### UI component interfaces

- `MoneyInput({ required?: boolean; label: string; onChange(pennies: number | null): void })` — masks to digits plus at most one decimal point; formats display as `$#,###.##`; renders `ErrorList` below when invalid; shows required marker; emits pennies (Requirements 5.1–5.5).
- `PercentInput({ required?: boolean; label: string; onChange(scaled: number | null): void })` — same masking; preserves up to four decimals; accepts zero; emits scaled-by-ten-thousand; error on negative or >30% (Requirements 6.1–6.5).
- `MonthYearPicker({ label: string; onChange(val: { month: number; year: number } | null): void })` — renders `<input type="month">`; also accepts typed `mm/yyyy`; validates and emits a month/year object (Requirements 7.1–7.4).
- `TabbedToolSwitcher({ tabs: { id: string; label: string }[]; activeId: string; onSelect(id: string): void })` — renders only the active tab's children (Requirements 2.3, 2.4).
- `ErrorList({ messages: string[] })` — renders error messages below an input or tool.
- `CalculateButton({ onClick(): void })` — never disabled (Requirement 9.5).
- `YetiMascot()` — inline SVG, palette variables only, idle animation (Requirement 3.5).
- `PayoffChart({ baseline: Row[]; accelerated: Row[]; summaryRows: SummaryRow[] })` — Recharts line chart of both balance trajectories plus a visually hidden summary `<table>` containing the same data for screen readers (Requirement 3.6).

App-only components: `SharedInputsPanel`, `ExtraPrincipalTool`, `LumpSumTool`, `ResultDisplay` (with aria-live and PMI Request Date conditional), `DisclaimerFooter`, and the persistence/PII-scrub layer.

### Design tokens

`tokens/winter.css` defines:

- Approximately five core colors (e.g. glacier white, frost blue, ice blue, midnight slate, arctic teal)
- Spacing and padding scale as winter-named properties (`--meltdown-snow-gap`, etc.)
- Responsive breakpoints (`--meltdown-breakpoint-sm: 480px`, `--meltdown-breakpoint-md: 768px`, `--meltdown-breakpoint-lg: 1024px`)

A tokens unit test asserts palette pairings meet WCAG 2.1 AA contrast; a lint rule rejects hard-coded literals outside the tokens file. The layout uses `@container` or `@media` queries referencing the breakpoint variables — mobile-first, single-column base, expanding to side-by-side shared inputs + results at `md` and above (Requirements 3.1–3.4, 3.8, 3.9).

### Persistence and PII scrubbing

A single persistence module wraps all localStorage calls in try/catch (Requirement 1.5). It serializes shared inputs plus both tab amounts to one key. The loan name passes a digit-run check before persistence; five or more consecutive digits rejects with the account-number message and blocks that write (Requirements 14.1–14.3). The payload never contains results or derived data.

### Branding assets

`public/` ships `favicon-32.png` and `favicon-180.png` (yeti face, palette colors), `site.webmanifest` referencing both for browser tabs and mobile home screens, and `yeti-og.svg` for sharing previews. The `<head>` links all three. The `YetiMascot` SVG source doubles as the design reference for the favicon artwork (Requirements 12.1–12.3).

## Data Models

- **Money**: integer pennies (`number`), display-formatted only at render boundaries.
- **Rate**: integer ten-thousandths (`number`); BigInt intermediates with half-up rounding for monthly interest; zero is valid.
- **P&I derivation**: `piPaymentPennies = totalMonthlyPaymentPennies − (escrowPennies ?? 0) − (pmiPennies ?? 0)`, computed in the app layer before the engine is called (Requirement 8.2).
- **Calendar**: `MonthIndex → (calendarMonth, calendarYear)` seeded from `referenceMonth/referenceYear`; payoff is the final row's calendar date (Requirement 8.17).
- **localStorage payload**: `{ inputs, extraPrincipalPennies, lumpSumPennies }`, restored on load, removed on Clear/Reset, silently skipped on storage failure (Requirements 1.2, 1.3, 1.5, 2.6).

## Error Handling

- **Component validation**: Money/Percent Inputs validate on change and blur; violations set the error state and render messages below the box; the Calculate Button stays enabled; the active tool shows "Please correct the required inputs" when any required field is empty or in error (Requirements 5.3, 6.3, 9.4).
- **Engine errors**: `INSUFFICIENT_PAYMENT` when P&I payment ≤ first month's interest (Requirement 8.10); `NO_PAYOFF` when 1200 payments cannot reach zero (Requirement 8.14). Both render as friendly messages in `ResultDisplay`, never as thrown exceptions.
- **Storage failures**: silently swallowed; app continues without persistence (Requirement 1.5).
- **Safeguard blocks**: flag or block injected prompts, destructive/credential-bearing commands, and unvetted installs (Requirements 16.6, 16.7).

## Testing Strategy

- **Engine unit tests (Vitest)**: P&I derivation, pennies rounding (half-up), final-payment absorption, escrow exclusion, PMI 78%/midpoint cutoffs, no-cutoff case, PMI request date computation, lump-sum payoff, zero-extra equivalence, zero-rate schedule, reference-date mapping, both error unions (Requirements 8.x).
- **Engine property tests (fast-check, ≥100 iterations)**: the correctness properties below.
- **Component tests (Vitest + RTL)**: masking, formatting, error messages, required markers, month/year picker native and typed modes, tab switching, aria-live announcement, Calculate always enabled (Requirements 5.x, 6.x, 7.x, 2.3–2.5, 9.5).
- **Storybook**: stories for every `ui` component demonstrating all states; `@storybook/test` interaction tests and visual snapshots (Requirements 4.3, 4.4).
- **E2E (Playwright)**: shared inputs, P&I derivation visible in results, tab switching with preserved amounts, Calculate both tools, Interest Saved, PMI Avoided, fewer payments, payoff date, PMI Request Date conditional display, yeti mascot and chart + data table present, aria-live announcement, empty state, reset, localStorage restore and storage-failure graceful degradation, responsive layout at 360px and 768px viewports, favicon/title/manifest, disclaimer, zero outbound network calls (Requirements 1.x, 2.x, 3.x, 9.x, 10.x, 11.x, 12.x, 15.1).
- **Repository gates**: husky pre-commit applying the React code review checklist from `.kiro/steering/react-code-review.md`, ESLint/Prettier, unit, Playwright E2E; pre-merge Spec Conformance Check; safeguard port and removal of `.claude` (Requirements 16.3–16.8).
- **Not property-based**: layout presence, breakpoint behavior, Storybook port, scripts, disclosure text, persistence restore, tab-state, palette contrast, keyboard/focus accessibility, branding assets, README existence are example/integration/browser tests.

## Correctness Properties

The engine package, the input mask/format helpers, and the result derivation carry property-based tests; all other acceptance criteria are routed to the example, edge-case, integration, and browser tests described in Testing Strategy. The suite uses fast-check with at least 100 iterations per property, and each property below maps one-to-one to a property test file in `engine/` or `ui/`.

### Property 1: Mask projection and idempotence

For every string a user can type, the money and percent mask functions produce a projection containing only digits and at most one decimal point, and re-masking that projection changes nothing. **Validates: Requirements 5.1, 6.1**

### Property 2: Money format round trip

For every non-negative integer penny amount within the safe integer range, parsing the formatted display (`$#,###.##`) yields exactly the original pennies, and every formatted string contains a leading dollar sign, commas as thousands separators, and exactly two decimal places. **Validates: Requirements 5.2, 5.5, 8.1**

### Property 3: Percent scale round trip

For every rate string of up to four decimal places including zero, the scaled-by-ten-thousand integer equals the entered decimal multiplied by ten thousand, and reformatting the scaled value reproduces the entered precision. **Validates: Requirements 6.2, 6.4, 6.5**

### Property 4: Row conservation invariant

For every generated valid engine input, every schedule row satisfies interest pennies plus principal pennies equaling the applied P&I payment amount (with the final row reduced to close exactly), end balance equaling start balance minus principal, escrow never affecting principal, and every monetary field remaining an integer penny amount. **Validates: Requirements 8.1, 8.4, 8.6**

### Property 5: Interest reference-model equivalence

For every generated row of every generated schedule, the engine's interest pennies equal an independent BigInt reference computing roundHalfUp(balance × rateTenThousandths / 12 / 10000); for zero rate, every row's interest is zero. **Validates: Requirements 8.3, 8.18**

### Property 6: Terminal closure and schedule bounds

For every generated payable input, the schedule's final row ends at exactly zero pennies with an adjusted final payment, no rows exist after the first zero-balance row, and the schedule length never exceeds 1200 rows. **Validates: Requirements 8.5, 8.11**

### Property 7: PMI cutoff reference model

For every generated input with PMI, the cutoff month equals the earlier of the first baseline-scheduled month at or below 78% of Original Home Value and the Loan Term Months midpoint; when neither is supplied, every row carries full PMI; every row before the cutoff carries the full PMI amount and every row after carries zero. **Validates: Requirements 8.7, 8.8, 8.9, 8.13**

### Property 8: Generated error conditions

For every generated input whose P&I payment does not exceed the first month's rounded interest, the engine returns the INSUFFICIENT_PAYMENT error result; for every generated input that cannot amortize within 1200 months, the engine returns the NO_PAYOFF error result. **Validates: Requirements 8.10, 8.14**

### Property 9: Lump-sum payoff implication

For every generated input whose lump sum equals or exceeds the outstanding balance, the schedule contains exactly one further payment dated the next scheduled month. **Validates: Requirements 8.12, 10.2**

### Property 10: Zero-extra metamorphic equivalence

For every generated valid input, an extra principal of zero produces a schedule and result identical to the baseline schedule, with zero interest saved, zero PMI avoided, and zero fewer payments. **Validates: Requirements 8.15, 9.2**

### Property 11: Acceleration monotonicity

For every generated valid input and every pair of acceleration amounts where the larger combines at least the smaller's extra principal and lump sum, the larger acceleration never yields more scheduled months nor more total interest nor more PMI paid than the smaller. **Validates: Requirements 9.2, 9.3, 10.3**

### Property 12: Engine purity

For every generated valid input, repeated engine invocations return deeply equal results containing no clock-derived values. **Validates: Requirements 8.16**

### Property 13: Calendar mapping reference model

For every generated valid input, row k's calendar month and year equal the reference month advanced by k minus one months, and the reported payoff date equals the final row's calendar month and year. **Validates: Requirements 8.17, 9.3, 10.3**
