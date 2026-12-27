# Implementation Plan: Mortgage Paydown Calculator

## Overview

This plan implements the Meltdown mortgage payoff calculator as an npm-workspaces repository (tokens, engine, ui, app) with tests-first engine and component work, Storybook-backed shared components, Playwright browser coverage, and repository gates (pre-commit review/lint/test gate, pre-merge Spec Conformance Check) plus the ported Repository Safeguards. Tasks follow the build order locked in design.md: safeguards and steering first, tokens (including responsive breakpoints), then engine (unit plus thirteen property suites), then the component library, then app screens, then the git gates.

## Tasks

### 1. Repository Scaffolding, Steering, and Safeguards

- [x] 1.1 Initialize the git repository on `main`, scaffold the npm-workspaces root with `tokens/`, `engine/`, `ui/`, `app/`, `public/`, and `scripts/`, and define the canonical package scripts (`dev` with Vite hot reload, `storybook` on its own port, `test:unit`, `test:e2e`, `lint`). _Requirements: 16.1, 16.2_
- [x] 1.2 Author the steering files: working agreements (spec-first change flow, tests written before implementing code, commit messages under 2000 characters referencing requirement numbers), the approved package list (React 19, Vite, TypeScript, Vitest, React Testing Library, fast-check, Storybook plus test runner, Playwright, Recharts, husky, lint-staged, ESLint, Prettier), canonical scripts, and the Repository Safeguards policy. _Requirements: 16.3_
- [x] 1.3 Port the five Repository Safeguards from the legacy Claude hook suite into `.kiro/hooks/` — the prompt-injection scan (UserPromptSubmit), the destructive-shell blocker and the credential and supply-chain scans (PreToolUse on shell/file-write tools), and the PII code scan (PostToolUse on file writes) — adapting each script's stdin JSON parsing to Kiro's payload shape, wiring the corresponding hook JSON definitions, and verifying each fires correctly on a dry-run. _Requirements: 16.6, 16.7_
- [x] 1.4 After the ported safeguards are verified live, remove the legacy `.claude` directory from the repository so the Claude-format hooks and settings no longer shadow the Kiro toolchain. _Requirements: 16.6, 16.7_
- [x] 1.5 Copy the react-code-review skill guidance from the user's skills directory into a steering file so the review checklist is always in context, and reference it as the checklist the pre-commit gate applies. _Requirements: 16.3, 16.4_
- [x] 1.6 Build the `tokens` package: `winter.css` with roughly five core cool-blue colors, spacing and padding scales, and responsive breakpoint custom properties (`--meltdown-breakpoint-sm/md/lg`) all as winter-named custom properties; a contrast unit test asserting WCAG 2.1 AA pairings; and a lint rule rejecting hard-coded color/padding/spacing literals outside the tokens file. _Requirements: 3.1, 3.2, 3.3, 3.4, 3.8, 3.9_

### 2. Engine Package (Tests First)

- [x] 2.1 Scaffold the `engine` package with the `EngineInput`/`EngineResult`/`Row` types including the new `piPaymentPennies`, `loanTermMonths`, `pmiAvoidedPennies`, `pmiRequestMonth/Year`, and `pmiAutoTerminationMonth/Year` fields; the BigInt round-half-up interest helper; and the schedule/PMI/results module skeletons. _Requirements: 8.1, 8.2, 8.3, 8.7, 8.8, 8.9, 8.13_
- [x] 2.2 Write the engine unit tests first (P&I derivation, row rounding, final-payment absorption, escrow exclusion, PMI 78%/midpoint cutoffs, no-cutoff case, PMI request date, PMI avoided, lump-sum payoff, zero-extra equivalence, zero-rate schedule, reference-date mapping, both error results), then implement the engine until they pass. _Requirements: 8.1–8.18, 10.2_
- [x] 2.3 Write the Property 4 property test file (row conservation invariant) with fast-check at 100+ iterations and make it pass. _Property 4; Requirements: 8.1, 8.4, 8.6_
- [x] 2.4 Write the Property 5 property test file (interest reference-model equivalence including zero-rate). _Property 5; Requirements: 8.3, 8.18_
- [x] 2.5 Write the Property 6 property test file (terminal closure, zero-balance stop, 1200-row bound). _Property 6; Requirements: 8.5, 8.11_
- [x] 2.6 Write the Property 7 property test file (PMI cutoff reference model including midpoint, home-value, and no-cutoff cases). _Property 7; Requirements: 8.7, 8.8, 8.9, 8.13_
- [x] 2.7 Write the Property 8 property test file (generated INSUFFICIENT_PAYMENT and NO_PAYOFF error conditions). _Property 8; Requirements: 8.10, 8.14_
- [x] 2.8 Write the Property 9 property test file (lump sum at or above balance yields single-payment payoff). _Property 9; Requirements: 8.12, 10.2_
- [x] 2.9 Write the Property 10 property test file (zero extra principal equals baseline with zero savings and zero PMI avoided). _Property 10; Requirements: 8.15, 9.2_
- [x] 2.10 Write the Property 11 property test file (acceleration monotonicity in months, interest, and PMI paid). _Property 11; Requirements: 9.2, 9.3, 10.3_
- [x] 2.11 Write the Property 12 property test file (engine purity and repeated-invocation equality). _Property 12; Requirements: 8.16_
- [x] 2.12 Write the Property 13 property test file (calendar mapping reference model and payoff date). _Property 13; Requirements: 8.17_
- [x] 2.13 Checkpoint: run the full engine unit and property suites green with requirement-ID traces in test names before any `ui` work begins. _Requirements: 8.1–8.18_

### 3. Component Library (Tests and Stories First)

- [x] 3.1 Implement the shared mask helpers with the Property 1 property test file (digit/one-decimal projection and idempotence). _Property 1; Requirements: 5.1, 6.1_
- [x] 3.2 Implement the money format/parse helpers with the Property 2 property test file (pennies-to-display round trip and `$#,###.##` shape). _Property 2; Requirements: 5.2, 5.5, 8.1_
- [x] 3.3 Implement the percent scale helpers with the Property 3 property test file (four-decimal round trip including zero). _Property 3; Requirements: 6.2, 6.4, 6.5_
- [x] 3.4 Build the Money Input component tests first (masking, formatted display, error state with messages below, required marker, pennies callback), then implement it. _Requirements: 5.1–5.5_
- [x] 3.5 Build the Percent Input component tests first (masking, four-decimal display, zero valid, negative and over-30 error state, scaled callback), then implement it. _Requirements: 6.1–6.5_
- [x] 3.6 Build the Month/Year Picker component tests first (native month input, typed mm/yyyy acceptance, invalid-entry error state, month/year object callback), then implement it. _Requirements: 7.1–7.4_
- [x] 3.7 Build the Tabbed Tool Switcher, Error Message List, and Calculate Button component tests first (two-tab rendering, only-active-child display, error list placement, button never disabled), then implement them. _Requirements: 2.3, 2.4, 9.4, 9.5_
- [x] 3.8 Build the Yeti Mascot (inline SVG, palette variables only, idle animation) and Payoff Chart (Recharts line chart + visually-hidden summary data table, palette variables only) with component tests asserting they render and the data table is present. _Requirements: 3.5, 3.6, 4.2_
- [x] 3.9 Configure Storybook for the `ui` package on a distinct port and author stories plus `@storybook/test` interaction tests and visual snapshots for every component, covering all states, the accessible data table, and responsive behavior. _Requirements: 4.2, 4.3, 4.4_
- [x] 3.10 Checkpoint: run the ui unit, property, and Storybook interaction/visual suites green before any app screen consumes the library. _Requirements: 4.1, 4.6_

### 4. App Screens

- [x] 4.1 Build the Shared Inputs Panel with the total-monthly-payment primary field, the escrow and PMI breakdown fields labeled as optional components, the loan balance, rate, loan name, Original Home Value, Loan Term Months, and reference month/year (using MonthYearPicker), all with required-field wiring and shared state outside the tabs. _Requirements: 2.1, 2.2, 2.5, 2.10_
- [x] 4.2 Build the persistence and PII scrub layer: try/catch-wrapped localStorage reads and writes (silent on failure), payload serializing shared inputs plus both tab amounts, loan-name digit-run rejection, scrubbed-fields-only payload, and the Clear/Reset control. _Requirements: 1.2, 1.3, 1.5, 2.6, 14.1, 14.2, 14.3_
- [x] 4.3 Build the P&I derivation in the app layer (total payment minus escrow minus PMI before engine call), the tabbed tools with their Money Inputs, the always-enabled Calculate Button, the invalid-input warning, the default reference month/year, empty state before first Calculate, and tab-state preservation. _Requirements: 2.3, 2.4, 2.7, 2.8, 2.9, 8.2, 9.1, 9.4, 9.5, 10.1_
- [x] 4.4 Build the ResultDisplay with aria-live region announcing new results, rendering Interest Saved, PMI Avoided, fewer payments in months and years, payoff month and year, the PMI Request Date conditional (shown only when PMI is non-zero and balance exceeds 80% of Original Home Value), and the PMI auto-termination date alongside it. _Requirements: 3.10, 9.2, 9.3, 10.3, 11.1, 11.2_
- [x] 4.5 Wire the Yeti Mascot and Payoff Chart (with its accessible data table) into the results area; add the disclosure footer; validate keyboard operability and focus visibility across inputs, tabs, and Calculate; verify no outbound network requests. _Requirements: 1.1, 1.4, 3.5, 3.6, 3.7, 15.1_
- [x] 4.6 Apply mobile-first responsive layout using breakpoint tokens: single-column at 360px stacking panel above tools, expanding to side-by-side at `md` breakpoint; verify at 360px and 768px. _Requirements: 3.8, 3.9_
- [x] 4.7 Add branding: `<title>Meltdown</title>`, favicon links in `<head>` to `favicon-32.png` and `favicon-180.png`, `site.webmanifest`, and all assets in `public/`; produce the yeti favicon artwork consistent with YetiMascot SVG. _Requirements: 12.1, 12.2, 12.3_
- [x] 4.8 Write the README with the five required sections (what Meltdown is and what problem it solves, libraries integrated and how they serve the product, how to run locally with link to live deployment, product and technical decisions with reasoning, what the author would change or add), plus a Phase 2 section noting biweekly payment support and multi-debt snowball/avalanche planning. _Requirements: 13.1, 13.2_
- [x] 4.9 Checkpoint: run the full app, component, engine, and Storybook suites green before wiring the repository gates. _Requirements: 4.6, 16.8_

### 5. Repository Gates

- [x] 5.1 Wire the husky pre-commit gate running the React code review checklist, ESLint/Prettier, the unit suite, and the Playwright E2E suite, blocking commits on failure. _Requirements: 16.4_
- [x] 5.2 Implement the pre-merge Spec Conformance Check script that cross-references requirement IDs in test names against the spec artifacts and blocks merges to `main` on gaps, with a fixture-repo dry-run test. _Requirements: 16.5, 16.8_
- [x] 5.3 Author the Playwright E2E suite: shared inputs with labeled fields, P&I derivation visible in results, tab switching with preserved amounts, Calculate on both tools showing Interest Saved / PMI Avoided / fewer payments / payoff date, PMI Request Date conditional display, yeti mascot and chart with data table, aria-live announcement, empty state, reset, localStorage restore, storage-failure graceful degradation, responsive layout at 360px and 768px, favicon/title/manifest, disclaimer, and zero outbound network calls. _Requirements: 1.1, 1.2, 1.4, 1.5, 2.6, 2.7, 2.8, 2.10, 3.5, 3.6, 3.7, 3.8, 3.10, 9.2, 9.3, 9.4, 10.3, 11.1, 12.1, 15.1, 16.8_

### 6. Design Library Rework (Product-Owner Review After Each Component)

- [x] 6.1 Move the Yeti Reference Artwork from `app/public/Joyful Snowy Yeti Cartoon.png` to `ui/src/assets/yeti-reference.png` so it no longer ships with the app; amend `.kiro/steering/packages-and-scripts.md` to approve `@fontsource-variable/fredoka` and `@fontsource-variable/inter` (tokens workspace) and the `storybook:build` and `storybook:test` root scripts; then install the fonts and add the two scripts. _Requirements: 3.5, 3.11, 16.3, 16.9_
- [x] 6.2 Rework the tokens and add the Storybook Foundations section, tests first: Brand Font tokens and `fonts.css` applied to Storybook and the app (Fredoka for title and headings, Inter with tabular figures for everything else), the Error Color and mascot accent color with contrast tests, border-width, radius, and focus-ring tokens, a static test rejecting `dashed`/`dotted` borders and dashed chart strokes, and Foundations stories for Colors, Typography (real labels, inputs, an error message, and result figures in both fonts), Spacing, and Breakpoints. _Requirements: 3.1, 3.2, 3.3, 3.4, 3.11, 3.12, 4.7_
- [x] 6.3 Product-owner review checkpoint: Foundations (palette, Error Color, Brand Fonts, spacing) approved in Storybook before any component rework starts. _Requirements: 3.1, 3.11, 4.7_
- [x] 6.4 Replace `CalculateButton` with a general `Button` component, tests and stories first: one visual style with no variants, a required `label` prop with no default (a type error when missing; a test fails on an empty label), solid visible border, single offset focus ring, never disabled; the stories show a few different labels plus a keyboard-focus story, and the default story's test leaves focus off the button; delete `CalculateButton` and keep the app compiling with `<Button label="Calculate" onClick={...} />`. _Requirements: 4.2, 9.5, 3.12, 3.14_
- [x] 6.5 Product-owner review checkpoint: Button approved in Storybook. _Requirements: 4.2, 9.5_
- [x] 6.6 Rework error messages and input styling across MoneyInput, PercentInput, MonthYearPicker, and TabbedToolSwitcher, tests first: ErrorList as unbulleted Error Color lines with an icon and a spacing token gap below the input, Error Color input border in the error state, solid borders only, and exactly one solid offset focus ring per control. _Requirements: 3.12, 3.13, 3.14, 5.3, 6.3, 7.5_
- [x] 6.7 Product-owner review checkpoint: error messages, input borders, and focus rings approved in Storybook. _Requirements: 3.13, 3.14_
- [x] 6.8 Rework MoneyInput to format as you type (`$1,234,567`, at most two decimals, caret preserved), normalizing to `$#,###.##` on blur, with the Property 14 property test file, updated component tests and stories, and a Playwright E2E spec that types key by key into the app's money fields (for example Loan balance: `1` → `$1`, `1234` → `$1,234`, `1234567` → `$1,234,567`, `1234.5` → `$1,234.5`, letters ignored, a third decimal ignored, blur → `$1,234.50`, cursor stays at the end and after a mid-string edit) all written first. _Property 14; Requirements: 5.1, 5.2, 5.5, 16.8_
- [x] 6.9 Rework PercentInput to format as you type with a trailing `%` (at most four decimals, caret before the `%`), trimming trailing zeros on blur, with the Property 15 property test file, updated component tests and stories, and a Playwright E2E spec that types key by key into the app's Annual interest rate field (for example `6` → `6%`, `6.125` → `6.125%`, a fifth decimal ignored, letters ignored, cursor stays before the `%`, blur on `6.1000` → `6.1%`, `31` shows the over-30 error) all written first. _Property 15; Requirements: 6.1, 6.2, 6.3, 6.4, 16.8_
- [x] 6.10 Product-owner review checkpoint: live masking in MoneyInput and PercentInput approved in Storybook. _Requirements: 5.1, 6.1_
- [x] 6.11 Rebuild MonthYearPicker as one masked `MM/YYYY` field with a calendar button and month-grid popover (previous/next year, arrow keys, Enter, Escape, focus returned to the field), with the Property 16 property test file, component tests and stories, and a Playwright E2E spec that types `032027` into the app's reference month field and sees `03/2027`, then picks a month in the popover by mouse and by keyboard and sees the field update, all written first. _Property 16; Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 16.8_
- [x] 6.12 Product-owner review checkpoint: Month/Year Picker approved in Storybook. _Requirements: 7.1, 7.4_
- [x] 6.13 Switch YetiMascot to the product owner's Yeti Reference Artwork (the hand-drawn SVG was rejected): generate optimized transparent WebP and PNG copies at 1x and 2x for each size with a rerunnable script, render them with `<picture>`/`srcset`, fixed dimensions, and alt text, keep the reduced-motion idle bob, update tests and stories, regenerate the favicons and manifest icons from the artwork cropped to the face and raised hands, and verify with screenshots taken from the real Storybook page. _Requirements: 3.5, 12.2, 12.3_
- [x] 6.14 Product-owner review checkpoint: yeti mascot and favicons approved in Storybook and the browser tab. _Requirements: 3.5, 12.2_
- [x] 6.15 Rework PayoffChart, tests and stories first: monthly points with straight segments, accelerated line ending at payoff with a marker, compact currency ticks, the balance-axis title above the axis and clear of tick labels, no overlap between the first year label and `$0` where the axes meet, the legend centered under the plot area, solid gridlines, Brand Font legend and labels at a readable size, no unused space below the plot, zero violations in the Storybook Accessibility panel, and the accessible yearly data table kept. _Requirements: 3.6, 3.15, 3.11, 3.12_
- [x] 6.16 Product-owner review checkpoint: Payoff Chart approved in Storybook. _Requirements: 3.6, 3.15_
- [x] 6.17 Integrate the approved components into the app: swap in Button and the new MonthYearPicker, apply the Brand Fonts, update app unit tests, Playwright specs, and Storybook snapshots for the new behavior, run every suite green, and commit through the pre-commit gate. _Requirements: 2.2, 4.6, 9.5, 16.8_
- [x] 6.19 Apply the product owner's two final-review changes, tests first: (a) PayoffChart drops the in-plot "Paid off" text label, keeps the payoff dot, and puts the payoff month and year in the HTML legend entries ("Accelerated, paid off Jun 2051", "Baseline, paid off Mon YYYY"), with updated stories and snapshots; (b) ResultDisplay shows "137 fewer payments" at the figure size with "11 years, 5 months" on its own line below in body text; verify at 360px and 768px with screenshots that nothing overlaps or wraps. _Requirements: 3.15, 3.16, 9.3, 10.3_
- [x] 6.20 Rename and prefill the Start Month, tests first: the Shared Inputs Panel section becomes "Start date" with the field "Start month for the new payment" and help text saying it is the month the extra principal or lump sum begins and that payoff dates are counted from it; the field is prefilled with the current month and year when nothing is saved (injectable `now`), Clear/Reset restores the current month, and an emptied field falls back to the current month at Calculate; update the app unit tests, persistence tests, and Playwright specs (including `month-year.spec.ts` and `persistence.spec.ts`) for the new label and prefill; and confirm the PayoffChart legend is centered across the full chart card at every width per the amended Requirement 3.15. _Requirements: 2.2, 2.6, 2.9, 3.15_
- [x] 6.18 Product-owner review checkpoint: full app approved in the browser at 360px and 768px, including the 6.19 chart legend and fewer-payments changes. _Requirements: 3.8, 3.11, 3.15, 3.16_

### 7. Code Review Follow-ups

Findings from the `/react-code-review` skill run by the product owner in a separate session, all accepted as recommended (see COLLABORATION_LOG.md).

- [x] 7.1 Tooling fixes: commit the `.gitignore` entry for `.claude/`; add a `.prettierignore` listing only `.kiro/specs/*/tasks.meta.json` (the task tool rewrites that file, so it should not block the gate); and remove the ESLint "type: module" warning without changing lint behavior (for example rename `eslint.config.js` to `eslint.config.mjs` and update any references). _Requirements: 16.4_
- [x] 7.2 Review W5: reproduce whether Clear all inputs leaves an invalid draft in the Extra Principal or Lump Sum field, with a failing test first; if it reproduces, fix it (for example remount the tool fields with the reset key); if it does not, keep the test as a regression guard and report that no fix was needed. _Requirements: 2.6_
- [x] 7.3 Review W6: TabbedToolSwitcher sets `aria-controls` only on the selected tab, so no tab points at a panel that is not rendered, with tests first. _Requirements: 2.4, 3.7_
- [x] 7.4 Review W1: PayoffChart memoizes its chart series and yearly table with `useMemo` and draws the payoff markers with `ReferenceDot` instead of a per-point dot renderer, with no visible change (existing stories, a11y gate, and visual checks still pass). _Requirements: 3.6, 3.15_
- [x] 7.5 Review W3: the app loads PayoffChart lazily with `React.lazy` and `Suspense` so Recharts is in a separate chunk fetched at the first Calculate, with a fallback that reserves the chart's space; confirm the split in the `vite build` output and keep every e2e test green. _Requirements: 3.6, 1.1, 1.4_
- [x] 7.6 Review W7a and S5: extract a shared `useMaskedInput` hook for the caret-restore and neighbor-delete logic in MoneyInput, PercentInput, and MonthYearPicker so all three sync props the same way, and move the popover and month grid into a `MonthYearPopover` component, with no behavior change (all existing unit, property, Storybook, and e2e tests stay green). _Requirements: 5.1, 6.1, 7.1, 7.2, 7.3, 7.4, 7.6_
- [x] 7.7 Review W7b: the Month/Year Picker popover closes when keyboard focus leaves it, with component and e2e tests first. _Requirements: 7.4_
- [x] 7.8 Review W2: add a `describedBy` prop to MoneyInput and MonthYearPicker and link the Start Month help text and the PMI help text to the fields they describe, with tests first. _Requirements: 3.7, 2.9_
- [x] 7.9 Review S7: after Calculate with missing or invalid inputs, keyboard focus moves to the "Please correct the required inputs" warning, with component and e2e tests first. _Requirements: 9.4_
- [x] 7.10 Review S1, S2, S3, S6 cleanup: make TabbedToolSwitcher generic over its tab id type (removing the `as ActiveTool` cast), remove the unneeded `useCallback` wrappers and the unused `reset` from `useMortgageInputs`, give the results heading an id from `useId`, and wrap the interactions in `App.accessibility.test.tsx` in `act` so no `act(...)` warnings are logged. _Requirements: 2.3, 3.7_
- [x] 7.11 Review S4: add a Component Library `TextInput` (label, help text via `describedBy`, ErrorList, required marker) with tests and stories first, and replace the app's reuse of the money-input CSS for the loan name and loan term fields, with no visible change. _Requirements: 4.2, 4.5, 3.13_
- [x] 7.12 Product-owner review checkpoint: TextInput approved in Storybook and in the app's loan name and loan term fields. _Requirements: 4.2, 3.13_
- [x] 7.13 Review W4: add an app-only `AppErrorBoundary` around `<App />` that shows a friendly message and a Reload button (the approved Button) instead of a blank page and sends nothing to the network, with tests first and a way to view it (for example a dev-only story or test route that forces an error). _Requirements: 1.6_
- [x] 7.14 Product-owner review checkpoint: the error screen approved. _Requirements: 1.6_
- [x] 7.15 Add `CODEBASE.md` beside `README.md`: an annotated directory tree of every workspace and its main source folders and files, linked from the README, plus a repo test that fails when a workspace or source folder exists that the tree does not list. _Requirements: 13.3_
- [x] 7.16 Checkpoint: run every suite green (unit, property, `storybook:test`, e2e, lint, format) and `bash scripts/spec-conformance.sh --run-tests` with zero gaps and zero stale IDs, and commit through the pre-commit gate. _Requirements: 16.4, 16.5, 16.8_
- [x] 7.17 Product-owner review checkpoint: final check in the app of the popover closing on Tab-out, focus moving to the warning after Calculate, and the `CODEBASE.md` tree. _Requirements: 7.4, 9.4, 13.3_

### 8. PMI Cancellation by Request

The product owner found that extra payments never reduced PMI with a home value entered. The automatic 78% date follows the original schedule by law, but a borrower may request cancellation once the actual balance reaches 80%. These tasks model that, and hide the overstated PMI Avoided figure when no cutoff is known (option A). They run before the remaining section 7 tasks.

- [x] 8.1 Engine, tests first: write unit tests with hand-computed fixtures and the Property 17 property test file (fast-check, at least 100 runs) before the code, see them fail, then add `acceleratedPmiRequestMonth`, `acceleratedPmiRequestYear`, `acceleratedPmiRequestIndex`, and `pmiAvoidableByRequestPennies` to the engine result. Fixtures cover: extra principal moving the request date earlier, a lump sum reaching 80% in the first month, zero extra equal to the baseline date, the automatic cutoff on or before the request month (avoidable amount 0), no home value (fields absent), and a starting balance already at or below 80% (fields absent). Existing Properties 4–13 stay green. _Property 17; Requirements: 11.3, 11.5_
- [x] 8.2 Results display, tests first: component and Playwright tests written and seen failing before the code, then ResultDisplay shows the Accelerated PMI Request Date with months sooner (only when earlier than the baseline date), the PMI Avoidable by Request figure with its servicer-approval note (only when greater than zero), and, when PMI is non-zero with neither home value nor loan term, hides PMI Avoided and shows "Add your original home value to see how much PMI you could save." The aria-live summary stays accurate, and tokens only. _Requirements: 9.2, 10.3, 11.4, 11.5, 11.6_
- [x] 8.3 Product-owner review checkpoint: the new PMI request lines, the avoidable figure and note, and the no-home-value note approved in the app with sample loans. _Requirements: 11.4, 11.5, 11.6_

### 9. Focus the First Invalid Field

During the final review the product owner asked for Calculate to take her to the first field in error rather than to the warning box. Requirement 9.4 is amended and 9.6 is new.

- [x] 9.1 Calculate-time field errors and first-invalid-field focus, tests first. Write component and Playwright tests and see them fail before changing code. Then key `buildEngineInput` problems by field, show each empty required field's own error message and the escrow-plus-PMI error on Total monthly payment after Calculate (never before the first Calculate, and cleared when that field changes), move focus to the first field with `aria-invalid="true"` in page order on each Calculate press, and stop focusing the warning box (remove its `tabIndex`; it stays as an unfocused summary). Update the existing Req 9.4 tests that expected focus on the warning. Also remove the redundant 4.5 entry from `scripts/spec-conformance-exemptions.json`, since 4.5 now has a traced test. _Requirements: 9.4, 9.6, 4.5_
- [x] 9.2 Product-owner review checkpoint: Calculate with empty or invalid fields shows each field's own error and moves focus to the first one. _Requirements: 9.4, 9.6_

### 10. TypeScript Linting and Type-Check Gate

The product owner found that `npm run lint` never linted a `.ts` or `.tsx` file and that `tsc --noEmit` was not in the pre-commit gate. These tasks close that gap. `eslint-plugin-jsx-a11y` is excluded at the product owner's direction.

- [x] 10.1 Approve and wire the linters, tests first: amend `.kiro/steering/packages-and-scripts.md` to approve `typescript-eslint` and `eslint-plugin-react-hooks` (root workspace) and the new canonical `typecheck` script; install them through the normal path; extend `eslint.config.mjs` with a `**/*.{ts,tsx}` block using the typescript-eslint recommended config plus `react-hooks/rules-of-hooks` and `react-hooks/exhaustive-deps` as errors, keeping the existing token-literal rules and moving the TS/TSX hex-color and inline-px checks into ESLint; add the root `typecheck` script (`tsc --noEmit` in every workspace) and run it in `.husky/pre-commit` after lint; add repo tests proving that a `.tsx` file with a hooks violation, an unused variable, or a hex color fails `npm run lint`, and that the pre-commit hook runs `typecheck`. Report every existing violation the new rules find, without fixing them yet. _Requirements: 16.3, 16.10, 16.11_
- [x] 10.2 Fix every violation the new rules report, tests first where a finding is a real bug (for example a missing hook dependency that causes stale state). Don't silence rules with disable comments unless a finding is a confirmed false positive, documented inline with the reason. Retire `scripts/lint-token-literals.sh` if ESLint now covers all of its checks, and trim `scripts/react-review-check.sh` to the checks ESLint does not cover, updating the pre-commit hook, steering, `CODEBASE.md`, and their repo tests to match. Every suite stays green, including spec conformance with zero gaps. _Requirements: 16.4, 16.10, 16.11_
- [x] 10.3 Product-owner review checkpoint: lint and type-check gate approved, with the list of violations found and how each was fixed. _Requirements: 16.10, 16.11_

### 11. Local Deployment to AWS

The product owner set up an AWS deploy user (local profile `meltdown-deploy`), an S3 bucket, and a CloudFront distribution, and wants to deploy from her own machine only, never from CI. The live URL is https://da0fgxad3lue8.cloudfront.net.

- [x] 11.1 Build and deploy scripts, tests first: add the root `build` and `deploy` scripts and `scripts/deploy.sh` per the design (main-and-clean guard, lint, typecheck, unit tests, build, `app/dist/index.html` check, assets synced with the immutable cache header, the rest synced with `no-cache` and `--delete`, then a `/*` CloudFront invalidation, all with `--profile meltdown-deploy`, plus a `--dry-run` flag); amend the steering file's canonical scripts with `build` and `deploy` and note the AWS CLI as a system tool; write repo tests that run the script against a stub `aws` on `PATH` to prove guard order, exact arguments, both cache headers, and no AWS call when a guard fails; confirm no AWS credentials exist anywhere in the repo; update the README (Live demo link https://da0fgxad3lue8.cloudfront.net, a short Deploy section, the `build` and `deploy` rows in the scripts table) and `CODEBASE.md`. Never run a real deploy in this task. _Requirements: 17.1, 17.2, 17.3, 17.4, 17.5, 16.3_
- [x] 11.3 Let the deploy's clean-tree check ignore only the three tool-rewritten tracking files (`COLLABORATION_LOG.md`, `.kiro/specs/*/tasks.md`, `.kiro/specs/*/tasks.meta.json`), tests first: in `tokens/repo/deploy.test.ts`, show that a deploy proceeds when only those files are modified, and is still blocked, with no `aws` calls, when any other file is modified, staged, or untracked, including a file whose name merely resembles a tracking file; then update `scripts/deploy.sh` and the README's Deploy section. _Requirements: 17.3_
- [x] 11.2 Product-owner checkpoint: the product owner runs `npm run deploy -- --dry-run`, then the real `npm run deploy` from her machine, and confirms the live site at https://da0fgxad3lue8.cloudfront.net shows the current build. _Requirements: 17.2, 17.3, 17.4_
- [-] 11.4 Fix the deploy test fixtures failing inside git hooks, tests first: the scratch repos in `tokens/repo/deploy.test.ts` inherit `GIT_INDEX_FILE`, `GIT_DIR`, and other `GIT_*` variables from a running commit, so the fixture's `git commit -m init` fails with "invalid object" and blocks the pre-commit gate. Add a test that runs the fixture with those variables set to the real repo's values and fails, then strip `GIT_*` variables from every git and deploy-script call the fixtures make (check the other `tokens/repo` tests for the same pattern). _Requirements: 16.4, 17.3_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.3", "1.4", "1.5", "1.6"] },
    { "id": 2, "tasks": ["2.1"] },
    {
      "id": 3,
      "tasks": [
        "2.2",
        "2.3",
        "2.4",
        "2.5",
        "2.6",
        "2.7",
        "2.8",
        "2.9",
        "2.10",
        "2.11",
        "2.12",
        "2.13"
      ]
    },
    {
      "id": 4,
      "tasks": [
        "3.1",
        "3.2",
        "3.3",
        "3.4",
        "3.5",
        "3.6",
        "3.7",
        "3.8",
        "3.9",
        "3.10"
      ]
    },
    {
      "id": 5,
      "tasks": ["4.1", "4.2", "4.3", "4.4", "4.5", "4.6", "4.7", "4.8", "4.9"]
    },
    { "id": 6, "tasks": ["5.1", "5.3"] },
    { "id": 7, "tasks": ["6.1"] },
    { "id": 8, "tasks": ["6.2"] },
    { "id": 9, "tasks": ["6.3"] },
    { "id": 10, "tasks": ["6.4"] },
    { "id": 11, "tasks": ["6.5"] },
    { "id": 12, "tasks": ["6.6"] },
    { "id": 13, "tasks": ["6.7"] },
    { "id": 14, "tasks": ["6.8", "6.9"] },
    { "id": 15, "tasks": ["6.10"] },
    { "id": 16, "tasks": ["6.11"] },
    { "id": 17, "tasks": ["6.12"] },
    { "id": 18, "tasks": ["6.13"] },
    { "id": 19, "tasks": ["6.14"] },
    { "id": 20, "tasks": ["6.15"] },
    { "id": 21, "tasks": ["6.16"] },
    { "id": 22, "tasks": ["6.17"] },
    { "id": 23, "tasks": ["6.19"] },
    { "id": 24, "tasks": ["6.20"] },
    { "id": 25, "tasks": ["6.18"] },
    { "id": 26, "tasks": ["5.2"] },
    { "id": 27, "tasks": ["7.1"] },
    { "id": 28, "tasks": ["7.2"] },
    { "id": 29, "tasks": ["7.3"] },
    { "id": 30, "tasks": ["7.4"] },
    { "id": 31, "tasks": ["7.5"] },
    { "id": 32, "tasks": ["7.6"] },
    { "id": 33, "tasks": ["7.7"] },
    { "id": 34, "tasks": ["7.8"] },
    { "id": 35, "tasks": ["7.9"] },
    { "id": 36, "tasks": ["7.15"] },
    { "id": 37, "tasks": ["7.13"] },
    { "id": 38, "tasks": ["7.14"] },
    { "id": 39, "tasks": ["8.1"] },
    { "id": 40, "tasks": ["8.2"] },
    { "id": 41, "tasks": ["8.3"] },
    { "id": 42, "tasks": ["7.10"] },
    { "id": 43, "tasks": ["7.11"] },
    { "id": 44, "tasks": ["7.12"] },
    { "id": 45, "tasks": ["7.16"] },
    { "id": 46, "tasks": ["9.1"] },
    { "id": 47, "tasks": ["9.2"] },
    { "id": 48, "tasks": ["7.17"] },
    { "id": 49, "tasks": ["10.1"] },
    { "id": 50, "tasks": ["10.2"] },
    { "id": 51, "tasks": ["10.3"] },
    { "id": 52, "tasks": ["11.1"] },
    { "id": 53, "tasks": ["11.3"] },
    { "id": 54, "tasks": ["11.2"] },
    { "id": 55, "tasks": ["11.4"] }
  ]
}
```

## Notes

- All engine and component tasks are authored tests-first per the steering working agreements; the property test files map one-to-one to design Properties 1–13.
- Task 1.3 must be verified live before task 1.4 removes `.claude`, so guard coverage never lapses mid-port.
- The P&I derivation (total minus escrow minus PMI) lives in the app layer, not the engine; task 2.1 types it as `piPaymentPennies` and task 4.3 computes it before invoking the engine.
- The PMI Request Date (80% threshold) is computed by the engine and displayed conditionally by task 4.4 per Requirements 11.1–11.2.
- The collaboration-log hooks and existing spec artifacts are already in place and are not duplicated as tasks.
- Section 6 reworks the design library after the product owner rejected the first version. Each review checkpoint task (6.3, 6.5, 6.7, 6.10, 6.12, 6.14, 6.16, 6.18) is completed only on the product owner's explicit approval, per the review rule in `.kiro/steering/working-agreements.md`.
- Task 6.19 also adds the fluid result figure size token required by Requirement 3.16 (chosen by the product owner over a tighter margin or smaller panel padding), so "137 fewer payments" fits on one line at 360px inside the panel's normal padding.
- Task 5.2 runs last because the Spec Conformance Check cross-references test names, which section 6 changes. A draft `scripts/spec-conformance.mjs` from an interrupted run exists and may be reused or replaced.
