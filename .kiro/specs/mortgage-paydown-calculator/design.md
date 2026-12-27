# Design Document

## Overview

Meltdown is a client-only single-page React application built as an npm-workspaces repository with four packages: a CSS design-tokens library, a pure amortization engine, a Storybook-backed shared component library, and the app itself. All money is integer pennies and all rates are integers scaled by ten thousand, so every dollar figure the app displays is derived from exact integer arithmetic with round-half-up cents, matching how US servicers build amortization schedules. The engine is a pure function with no clock or network access; the app layer supplies a reference month and year (defaulting to the current month) for calendar payoff dates.

Phase 2 (multi-debt snowball/avalanche planning, biweekly payment option) is out of scope; the engine package boundary is chosen so it can serve that phase later without changes to its existing API.

### Key Decisions

- **Workspace layout over a single package.** Separate `tokens`, `engine`, `ui`, and `app` workspaces keep the build order enforceable: tokens and engine ship with green tests before `ui`, and `ui` ships with green tests and stories before the app screens consume them (Requirements 4.1, 4.6).
- **Total monthly payment as the primary input.** The user enters the full amount they pay each month; the app derives P&I as Total Monthly Payment minus Escrow minus PMI before passing it to the engine. Field labels explicitly name all components so users who have been thinking in total payment aren't misled (Requirements 2.2, 2.10, 8.2).
- **Integer-only money.** Balances, payments, PMI, escrow, extra principal, lump sums, and results are integer pennies (`number`, safe below 2^53). Interest uses BigInt intermediate products: `interestPennies = roundHalfUp(balance * rateTenThousandths / (12 * 100 * 10000))`, because `rateTenThousandths` is the percentage times 10,000 (5.125% is 51250), computed as an exact BigInt division with half-up remainder handling, so no floating point ever touches a dollar amount (Requirements 5.5, 6.4, 8.1–8.5).
- **Engine purity.** The engine takes one input object and returns one result object; dates come from the supplied reference month/year, never from `Date.now()` inside the engine (Requirement 8.16). The app layer owns the Start Month: the "Start date" section prefills the Month/Year Picker with the current month and year when nothing is saved, Clear/Reset restores the current month, and an emptied field falls back to the current month at Calculate. The app passes the Start Month to the engine as `referenceMonth`/`referenceYear`, which is the month of row 1, so the first extra principal payment and the lump sum both land in it (Requirements 2.9, 8.17, 10.2). The current date comes from an injectable `now` so app tests stay deterministic.
- **Mascot and chart are first-class UI.** The Yeti Mascot and the Payoff Chart are always-rendered components in the `ui` package. The chart includes an accessible summary data table alongside the visual (Requirements 3.5, 3.6, 4.2).
- **PMI termination logic.** The engine derives the PMI cutoff as the earlier of: (a) the first baseline-scheduled month at or below 78% of Original Home Value, (b) the midpoint of Loan Term Months. If neither is provided, PMI runs for the life of the schedule. The app separately computes the PMI Request Date (80% of Original Home Value) and displays it in results when eligible (Requirements 8.7–8.9, 8.13, 11.1).
- **Mobile-first responsive layout.** The tokens library defines breakpoint custom properties; the layout uses fluid, mobile-first CSS with a single-column base that expands to multi-column at wider viewpoints. No JS breakpoint detection is used (Requirements 3.8, 3.9).
- **localStorage graceful degradation.** The persistence module wraps every read and write in try/catch; if the browser rejects storage (private mode, quota), the app continues silently (Requirement 1.5).
- **Zero-percent rate.** The engine accepts rateTenThousandths = 0 as valid; every month's interest is zero and payments reduce principal by the full P&I amount (Requirement 8.18, 6.5).
- **Design library rework, reviewed one component at a time.** The first component library was built without product-owner review and rejected. Every visual component is now reworked to the amended requirements and stops for the product owner's approval in Storybook before the next component starts and before the app consumes it (see the review rule in `.kiro/steering/working-agreements.md`).
- **Brand Fonts, self-hosted.** Fredoka (title and headings) and Inter (everything else, with `font-variant-numeric: tabular-nums` on figures) come from the `@fontsource-variable/fredoka` and `@fontsource-variable/inter` packages, imported once by the tokens package, so Vite bundles the font files and serves them from the app's own origin. No Google Fonts or other third-party request is made, which keeps the privacy guarantee of Requirement 1.4 and its Playwright test intact. Font families are tokens (`--meltdown-font-heading`, `--meltdown-font-body`) with system sans-serif fallbacks (Requirement 3.11).
- **Format as you type.** Money and Percent Inputs reformat on every input event instead of on blur. The displayed text is rebuilt from the masked value (`$` plus comma groups, or a trailing `%`), and the caret is restored by counting the significant characters (digits and the decimal point) to the left of the caret before formatting and placing the caret after the same count in the new text. Blur only normalizes decimals (`$1,234.50`, `5.125%`) (Requirements 5.1, 5.2, 6.1, 6.2).
- **One Month/Year field with a custom popover.** The native `<input type="month">` cannot display `MM/YYYY`, so the Month/Year Picker is a single masked text field plus a calendar button that opens a small month grid with previous and next year controls. It is built from plain React and ARIA (dialog with a grid of month buttons), with no new package (Requirements 7.1–7.6).
- **Generic Button.** `CalculateButton` becomes a general `Button` with one visual style, a required `label` prop with no default, a solid border, and no disabled state; the app passes the label "Calculate" (Requirements 4.2, 9.5).
- **Errors and focus.** Error messages render as unbulleted lines in the Error Color with an icon, separated from the input by a spacing token, and the input border turns the Error Color. Every control has one solid focus ring with an offset. All borders, outlines, and gridlines are solid (Requirements 3.12–3.14).
- **Yeti uses the reference artwork directly.** A hand-drawn SVG was tried and rejected by the product owner, so the Yeti Mascot renders the product owner's own artwork. A script generates optimized, transparent copies of `ui/src/assets/yeti-reference.png` at the sizes the component uses (1x and 2x for sm, md, and lg, as WebP with a PNG fallback), which Vite bundles and hashes; the 1.3 MB original is never shipped. The favicons are generated from the same artwork, cropped to the face and raised hands (Requirements 3.5, 12.2).
- **Code review follow-ups (section 7 of tasks.md).** After a code review scored the build 8/10:
  - PayoffChart memoizes its series and yearly table with `useMemo`, and draws the two payoff markers with Recharts `ReferenceDot` instead of a per-point dot renderer. The chart looks identical.
  - The app loads PayoffChart lazily with `React.lazy` and `Suspense`, so Recharts is in its own chunk fetched at the first Calculate. The fallback reserves the chart's space so nothing shifts.
  - A shared `useMaskedInput` hook in `ui` owns the caret-restore and neighbor-delete logic used by MoneyInput, PercentInput, and MonthYearPicker, so all three sync props the same way. MonthYearPicker's popover and month grid move into a `MonthYearPopover` component.
  - A new Component Library `TextInput` (plain text field with label, help text, error list, and `describedBy`) replaces the app's reuse of the money-input CSS for the loan name and loan term fields. It looks identical.
  - A top-level `AppErrorBoundary` (app-only) wraps `<App />` (Requirement 1.6).
  - Calculate-time field errors and focus (Requirements 9.4, 9.6): `buildEngineInput` returns its problems keyed by field (`balance`, `totalPayment`, `rate`) as well as the summary list. App holds those field errors after a Calculate press and passes them to the matching MoneyInput or PercentInput through the existing `errors` prop, so each field shows its own message and `aria-invalid`. Errors the inputs raise themselves (for example a rate over 30%, a loan term over 600, or a loan name with an account-number-like digit run) count too. Each Calculate press bumps a focus-request counter. An effect then focuses the first field in error in DOM order, found by querying `[aria-invalid="true"]` inside the inputs panel, then the active tool. A field's Calculate-time error clears when its value changes. The warning box near Calculate stays as a summary. It loses `tabIndex` and is never focused, and it keeps `aria-live="off"`, so the focused field's label and error, read through `aria-describedby`, are the single announcement.
  - MoneyInput and MonthYearPicker accept a `describedBy` prop so help text is linked to its field, and TabbedToolSwitcher sets `aria-controls` only on the selected tab (Requirement 3.7).
  - `CODEBASE.md` at the repository root holds an annotated tree of the workspaces (tokens, engine, ui, app), `scripts/`, and the `.kiro/` spec, steering, and hooks folders. A repo test in `tokens/repo/` lists the real workspace and source folders and fails when one is missing from the tree, so the map cannot drift (Requirement 13.3).
- **TypeScript linting and type-check gate (Requirements 16.10, 16.11).** The original ESLint setup linted only JS and CSS, because `typescript-eslint` was never approved, so no `.ts` or `.tsx` file was linted and `tsc --noEmit` was not part of the pre-commit gate. The product owner approved closing that gap:
  - `typescript-eslint` and `eslint-plugin-react-hooks` are added to the approved package list. `eslint-plugin-jsx-a11y` is deliberately excluded by the product owner.
  - `eslint.config.mjs` gains a block for `**/*.{ts,tsx}` with the typescript-eslint recommended config and the two React Hooks rules as errors. It keeps the existing CSS and JS token-literal rules and ignores build output.
  - The hex-color and inline-px checks that `scripts/lint-token-literals.sh` performs on TS and TSX move into ESLint `no-restricted-syntax` selectors. The script is retired only once ESLint enforces the same patterns. `scripts/react-review-check.sh` keeps only the checks ESLint does not cover.
  - A new canonical root script, `typecheck`, runs `tsc --noEmit` in every workspace. The pre-commit gate runs it after lint.
  - Existing violations the new rules report are fixed in place. Where a finding is a real bug, it gets a failing test first.
- **Local deployment to S3 and CloudFront (Requirement 17).** Releases are deployed from the product owner's machine only; CI never deploys and holds no AWS access.
  - **`npm run build`** (root) delegates to the app's `tsc --noEmit && vite build`, which writes `app/dist`.
  - **`npm run deploy`** runs `scripts/deploy.sh`, which uses `set -euo pipefail` and stops at the first failure. In order, it:
    1. refuses unless on `main` with a clean working tree. The check ignores only the three tracking files that tools rewrite on their own: `COLLABORATION_LOG.md` (appended by the collaboration-log hooks after every prompt and action), `.kiro/specs/*/tasks.md`, and `.kiro/specs/*/tasks.meta.json` (updated by the task tool). Any other modified, staged, or untracked file, including any change to code, tests, config, or docs, still blocks the deploy (Requirement 17.3);
    2. runs `npm run lint`, `npm run typecheck`, and `npm run test:unit`;
    3. runs `npm run build`;
    4. checks that `app/dist/index.html` exists, which guards `--delete` against syncing an empty or missing folder;
    5. syncs `app/dist/assets/` with `Cache-Control: public, max-age=31536000, immutable`;
    6. syncs the rest of `app/dist` (`index.html`, `site.webmanifest`, favicons) with `Cache-Control: no-cache`, using `--delete` so removed files disappear (the delete applies across the bucket, excluding nothing the build produces);
    7. runs `aws cloudfront create-invalidation --paths "/*"`.
  - **AWS identifiers.** Every AWS call passes `--profile meltdown-deploy`. The bucket, distribution ID, and profile are constants at the top of the script, and they are identifiers, not secrets. Credentials stay in the developer's `~/.aws` files.
  - **Dry run.** A `--dry-run` flag prints each command instead of running AWS calls, and passes `--dryrun` to `aws s3 sync`.
  - **Repo tests.** They run the script with a stub `aws` executable placed first on `PATH` and a temp git repo or env overrides. They verify the guard order, the exact arguments, the two cache headers, and that no AWS call happens when a guard fails.
  - **Dependencies.** The AWS CLI is a system tool, not an npm package, so no package approval is needed. `build` and `deploy` join the canonical scripts in the steering file.
- **Steering files as the process home.** Spec-first change flow, tests-first authorship, commit message conventions, the React code review checklist applied by the pre-commit gate, the approved package list, canonical scripts, and the Repository Safeguards policy live in `.kiro/steering/*.md` and are in context for every coding turn (Requirements 16.3, 16.4).

## Architecture

```mermaid
flowchart TD
  subgraph App Layer
    SI[Shared Inputs Panel\nstate + PII scrub + localStorage]
    TS[Tabbed Tool Switcher]
    EP[Extra Principal Tool]
    LS[Lump Sum Tool]
    CB[Button labeled Calculate]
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
  tokens/             winter.css (palette, fonts, spacing, borders,
                     breakpoints) + fonts.css + tokens.test
  engine/             src/{schedule,pmi,results}.ts + unit & property tests
  ui/                 src/{MoneyInput,PercentInput,MonthYearPicker,
                         TabbedToolSwitcher,ErrorList,Button,
                         YetiMascot,PayoffChart}.tsx
                     + src/foundations/*.stories.tsx (Colors, Typography,
                       Spacing, Breakpoints)
                     + src/assets/yeti-reference.png (design reference only)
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
      acceleratedPmiRequestMonth?: number; // accelerated balance first ≤ 80% of home value
      acceleratedPmiRequestYear?: number;
      acceleratedPmiRequestIndex?: number; // 1-based row index of that month
      pmiAvoidableByRequestPennies: number; // accelerated PMI after that month; 0 when n/a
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

**Accelerated PMI request date and PMI avoidable by request** (Requirements 11.3–11.5): under the Homeowners Protection Act, automatic termination at 78% follows the original schedule, but a borrower may request cancellation when the balance actually reaches 80% based on actual payments. Extra principal and lump sums move only that second date. The engine therefore also scans the **accelerated** schedule for the first row where `endBalancePennies * 100 ≤ originalHomeValuePennies * 80` (integer math), under the same eligibility conditions as the baseline request date. It returns that row's calendar month/year and 1-based month index as `acceleratedPmiRequestMonth`, `acceleratedPmiRequestYear` and `acceleratedPmiRequestIndex`, plus `pmiAvoidableByRequestPennies`: the sum of the accelerated schedule's `pmiPennies` on rows with `monthIndex` greater than that index. The automatic cutoff is unchanged, so this sum is zero when the automatic cutoff falls on or before the request month. The app shows the accelerated date only when it is earlier than the baseline request date, as months sooner (baseline index minus accelerated index), and shows the avoidable figure only when it is greater than zero (Requirements 11.4, 11.5). When PMI is non-zero and neither `originalHomeValuePennies` nor `loanTermMonths` is supplied, the engine still reports `pmiAvoidedPennies`, but the app hides it and shows the "Add your original home value" note instead, because without a cutoff the figure assumes PMI runs until payoff and overstates the savings (Requirement 11.6).

### UI component interfaces

- `MoneyInput({ required?: boolean; label: string; value?: number | null; onChange(pennies: number | null): void; errors?: string[] })` — formats as you type (`$1,234,567`, at most two decimals) with caret preservation; normalizes to `$#,###.##` on blur; error border and `ErrorList` below when invalid; required marker; emits pennies (Requirements 5.1–5.5, 3.13).
- `PercentInput({ required?: boolean; label: string; value?: number | null; onChange(scaled: number | null): void; errors?: string[] })` — formats as you type with a trailing `%` (at most four decimals) and caret preservation; trims trailing zeros on blur; accepts zero; emits scaled-by-ten-thousand; error above 30% (Requirements 6.1–6.5, 3.13).
- `MonthYearPicker({ label: string; value?: { month: number; year: number } | null; onChange(val: { month: number; year: number } | null): void })` — one masked `MM/YYYY` text field plus a calendar button opening a month-grid popover (dialog role, previous/next year buttons, arrow-key navigation, Enter to pick, Escape to close, focus returned to the field); validates and emits a month/year object (Requirements 7.1–7.6).
- `TabbedToolSwitcher({ tabs: { id: string; label: string }[]; activeId: string; onSelect(id: string): void })` — renders only the active tab's children (Requirements 2.3, 2.4).
- `ErrorList({ messages: string[]; id?: string })` — unbulleted lines in the Error Color, each with an error icon, spaced from the control above by a spacing token (Requirement 3.13).
- `Button({ label: string; onClick(): void })` — native button with one visual style (no variants), a solid border, and a single offset focus ring, never disabled. `label` is required and has no default; TypeScript rejects a Button without it, and an empty or whitespace-only label is a development error caught by a test. The app's Calculate Button is `<Button label="Calculate" onClick={...} />` (Requirements 4.2, 9.5, 3.14).
- `YetiMascot({ size?: 'sm' | 'md' | 'lg'; title?: string })` — a `<picture>` with WebP and PNG sources generated from the Yeti Reference Artwork, using `srcset` for 1x/2x, fixed width and height per size (no layout shift), `alt` from `title` (default "Meltdown the happy yeti"), and a gentle CSS idle bob disabled under reduced motion (Requirement 3.5).
- `PayoffChart({ baseline: Row[]; accelerated: Row[]; caption?: string })` — Recharts line chart with monthly points, straight (`linear`) segments, the accelerated line ending at payoff with a dot and no in-plot text label (the HTML legend entry reads "Accelerated, paid off Mon YYYY", and the baseline entry "Baseline, paid off Mon YYYY"), compact currency ticks (`$240K`), non-overlapping axis titles, solid gridlines, and Brand Font text; plus a visually hidden yearly summary `<table>` for screen readers (Requirements 3.6, 3.15).

App-only components: `SharedInputsPanel`, `ExtraPrincipalTool`, `LumpSumTool`, `ResultDisplay` (with aria-live and PMI Request Date conditional; the fewer-payments figure renders the count, "137 fewer payments", at the figure size, with "11 years, 5 months" on its own line below in body text, per Requirement 3.16), `DisclaimerFooter`, `AppErrorBoundary` (a class component around `<App />` that renders a friendly message and a Reload button, using the approved Button, and logs nothing to the network, per Requirement 1.6), and the persistence/PII-scrub layer. Component Library additions from the code review: `TextInput`, `MonthYearPopover`, and the `useMaskedInput` hook.

### Design tokens

`tokens/winter.css` defines:

- Approximately five core colors (e.g. glacier white, frost blue, ice blue, midnight slate, arctic teal)
- Spacing and padding scale as winter-named properties (`--meltdown-snow-gap`, etc.)
- Responsive breakpoints (`--meltdown-breakpoint-sm: 480px`, `--meltdown-breakpoint-md: 768px`, `--meltdown-breakpoint-lg: 1024px`)

- Two semantic colors: an Error Color (a cool-leaning red meeting 4.5:1 as text on Glacier White) and a mascot accent pink for the yeti's tongue and cheeks (decorative, used only inside the SVG)
- Font tokens `--meltdown-font-heading` (Fredoka) and `--meltdown-font-body` (Inter), each with a system sans-serif fallback, loaded by `tokens/fonts.css` from the self-hosted Fontsource packages
- Border and focus tokens: border width, radius, and a focus ring width and offset, so components carry no `1px`/`2px` literals
- A fluid result figure size token, defined in `winter.css` with `clamp()` and viewport units so it reaches the approved figure size at the small breakpoint (480px) and above and scales down slightly below it, with no media query and no literal outside the tokens file (Requirement 3.16)

A tokens unit test asserts palette pairings meet WCAG 2.1 AA contrast; a lint rule rejects hard-coded literals outside the tokens file; a static test rejects `dashed` and `dotted` anywhere in component and app CSS and in chart `strokeDasharray` props (Requirement 3.12). The layout uses `@container` or `@media` queries referencing the breakpoint variables — mobile-first, single-column base, expanding to side-by-side shared inputs + results at `md` and above (Requirements 3.1–3.4, 3.8, 3.9).

### Persistence and PII scrubbing

A single persistence module wraps all localStorage calls in try/catch (Requirement 1.5). It serializes shared inputs plus both tab amounts to one key. The loan name passes a digit-run check before persistence; five or more consecutive digits rejects with the account-number message and blocks that write (Requirements 14.1–14.3). The payload never contains results or derived data.

### Branding assets

`public/` ships `favicon-32.png` and `favicon-180.png`, `icon-192.png` and `icon-512.png`, and `site.webmanifest` referencing the 192 and 512 icons for mobile home screens. The `<head>` links `favicon-32.png` as the icon, `favicon-180.png` as the apple-touch-icon, and the manifest; there is no SVG favicon. All four PNGs are generated from the product owner's reference artwork (`ui/src/assets/yeti-reference.png`, cropped to the face and raised hands) by `scripts/generate-favicons.mjs` (Requirements 3.5, 12.1–12.3).

## Data Models

- **Money**: integer pennies (`number`), display-formatted only at render boundaries.
- **Rate**: integer ten-thousandths (`number`); BigInt intermediates with half-up rounding for monthly interest; zero is valid.
- **P&I derivation**: `piPaymentPennies = totalMonthlyPaymentPennies − (escrowPennies ?? 0) − (pmiPennies ?? 0)`, computed in the app layer before the engine is called (Requirement 8.2).
- **Start Month**: `{ month, year }` held in the shared inputs state, initialised to the current month when no saved value exists, persisted like the other inputs, and mapped to the engine's `referenceMonth`/`referenceYear` (Requirement 2.9).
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
- **Storybook**: stories for every `ui` component demonstrating all states; Foundations pages for colors, typography, spacing, and breakpoints; `@storybook/test` interaction tests and visual snapshots, run through the root `storybook:test` script (Requirements 4.3, 4.4, 4.7, 16.9).
- **Design-system static tests**: no `dashed`/`dotted` borders or dashed chart strokes; font tokens applied to headings and body; no font URL pointing at a third-party origin (Requirements 3.11, 3.12).
- **Product-owner review**: each reworked visual component stops after its stories for the product owner's approval in Storybook, recorded as its own review task in `tasks.md`.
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

For every generated row of every generated schedule, the engine's interest pennies equal an independent BigInt reference computing roundHalfUp(balance × rateTenThousandths / (12 × 100 × 10000)); for zero rate, every row's interest is zero. **Validates: Requirements 8.3, 8.18**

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

### Property 14: Live money formatting

For every string a user can type, the as-you-type money formatter produces text that starts with `$`, groups the integer part with commas, has at most two decimal digits, parses back to the same pennies as the masked digits, and is unchanged when formatted again; for every caret position, the number of digits and decimal points to the left of the restored caret equals the number to the left of the original caret. **Validates: Requirements 5.1, 5.5**

### Property 15: Live percent formatting

For every string a user can type, the as-you-type percent formatter produces text ending in `%` with at most four decimal digits, parses back to the same scaled value as the masked digits, and is unchanged when formatted again; the restored caret never sits after the `%` and keeps the same count of digits and decimal points to its left. **Validates: Requirements 6.1, 6.4**

### Property 16: Month/year mask round trip

For every valid month (1 to 12) and four-digit year, formatting gives exactly `MM/YYYY` with a zero-padded month and parsing that text returns the same month and year; for every typed string, the mask output contains only digits and at most one slash at position three, and masking it again changes nothing. **Validates: Requirements 7.1, 7.2, 7.6**

### Property 17: Accelerated PMI request reference model

For every generated valid input with non-zero PMI and an Original Home Value whose starting balance exceeds 80% of it, the Accelerated PMI Request Date equals the calendar month of the first accelerated row whose ending balance times 100 is at or below the home value times 80, computed independently with integer math. It is never later than the baseline PMI Request Date, and equals it when extra principal and lump sum are zero. The PMI Avoidable by Request equals the sum of accelerated-row PMI after that month, is never negative, and is zero when the automatic cutoff is on or before that month. **Validates: Requirements 11.3, 11.5**
