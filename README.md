# Meltdown

A front-end-only mortgage payoff calculator with a winter yeti theme. Enter your mortgage once, then see what happens if you pay extra principal every month or make a one-time lump sum payment.

Live demo: _coming soon_

## What I built and why

<!-- OWNER: rewrite this section in your own voice. -->

Many homeowners wonder whether an extra $200 a month, or a bonus applied once, is worth it. Lender statements rarely answer that. Meltdown answers it for one mortgage at a time.

The user is a homeowner with a current mortgage balance who wants a quick, private estimate. They enter their balance, total monthly payment, and interest rate. Optional fields (escrow, PMI, home value, loan term, reference month) refine the result. Meltdown then offers two tools:

- **Extra Principal:** a recurring extra amount applied every month.
- **Lump Sum:** a one-time amount applied at the next payment.

For each tool it reports:

- interest saved,
- PMI payments avoided (when PMI applies),
- payments eliminated, in months and years,
- the month and year the loan would be paid off,
- the PMI request date (80% of home value) and the PMI auto-termination date, when they apply.

A line chart compares the baseline and accelerated balances, and a yeti mascot keeps the page friendly.

## APIs and libraries

### External APIs

There are none. Meltdown has no backend and makes no network calls with user data. This is deliberate: mortgage figures never leave the browser (Req 1.1, 1.4).

### Browser APIs

| API                         | How it serves the product                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localStorage`              | Restores your entries on the next visit. Every read and write is wrapped in try/catch, so if storage is blocked or full the app keeps working silently. |
| `<input type="month">`      | Native month and year picker for the reference date. Typing `mm/yyyy` is also accepted.                                                                 |
| ARIA live regions           | Results are announced to screen readers when you press Calculate.                                                                                       |
| `prefers-reduced-motion`    | The yeti's idle animation is disabled for users who ask for reduced motion.                                                                             |
| Web app manifest (Req 12.3) | Lets the app be added to a phone home screen with the Meltdown name and yeti icon.                                                                      |

### Libraries

Only the packages in `.kiro/steering/packages-and-scripts.md` are used.

| Library                                                       | Purpose                                                                                        |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| React 19, React DOM                                           | UI for the app and the component library                                                       |
| Vite, `@vitejs/plugin-react`                                  | Dev server with hot reload, and production builds                                              |
| TypeScript                                                    | Type checking across all workspaces                                                            |
| Recharts                                                      | The balance trajectory line chart                                                              |
| Storybook (+ react-vite, essentials, a11y, test, test-runner) | Builds and tests each shared component on its own, with accessibility checks and DOM snapshots |
| Vitest, Testing Library, jsdom                                | Unit and component tests                                                                       |
| fast-check                                                    | Property-based tests for the engine and the input mask and format helpers                      |
| Playwright                                                    | End-to-end tests in a real browser                                                             |
| ESLint, Prettier, husky, lint-staged                          | Linting, formatting, and the pre-commit gate                                                   |

## Running it locally

### Prerequisites

Node 20 or later (`engines` in the root `package.json`) and npm.

### Setup

```sh
npm install
```

### Scripts

Run these from the repository root.

| Command             | What it does                                                        |
| ------------------- | ------------------------------------------------------------------- |
| `npm run dev`       | Starts the app with hot reload at http://localhost:5173             |
| `npm run storybook` | Starts Storybook for the component library at http://localhost:6006 |
| `npm run test:unit` | Runs the unit and property tests in every workspace                 |
| `npm run test:e2e`  | Runs the Playwright browser tests for the app                       |
| `npm run lint`      | Runs ESLint                                                         |
| `npm run format`    | Checks formatting with Prettier (`npx prettier --write .` fixes it) |

### Storybook test runner

With Storybook running, in a second terminal:

```sh
cd ui
npx test-storybook --url http://localhost:6006
```

Playwright browsers may need a one-time install: `npx playwright install chromium`.

### Merge gate

`bash scripts/spec-conformance.sh --run-tests` checks that every requirement is traced by a test, then runs the unit and end-to-end suites. The `pre-merge-commit` hook runs it on merges, and the `pre-push` hook runs it for pushes to `main`. Once the repo is on GitHub, CI would run the same command.

## Product decisions

<!-- OWNER: rewrite this section in your own voice. -->

- **Total monthly payment is the input.** People tend to think in the full payment, so the app asks for it and derives principal and interest as total minus escrow minus PMI. Labels name every component so nobody enters the wrong figure (Req 2.2, 2.10, 8.2).
- **Integer pennies and exact rounding.** All money is integer cents. Monthly interest uses BigInt arithmetic with round-half-up, matching how servicers build schedules, and the final payment closes the balance at exactly zero (Req 8.1 to 8.5).
- **PMI follows the Homeowners Protection Act.** PMI stops at 78% of original home value on the original schedule, or at the loan-term midpoint if that comes first. The 80% request date is shown only when PMI is present, a home value is entered, and the balance is still above 80% (Req 8.7 to 8.9, 11.1, 11.2).
- **Zero-percent loans are valid.** Every month's interest is zero (Req 6.5, 8.18).
- **No backend, no PII.** Data stays in the browser. The loan name rejects five or more consecutive digits so an account number cannot be entered or saved (Req 14.1 to 14.3).
- **Calculate is always enabled.** If a required input is missing or invalid, the tool shows a "Please correct the required inputs" warning instead of disabling the button (Req 9.4, 9.5).
- **Component library first.** Shared components were built, tested, and given Storybook stories before the app screens that use them (Req 4.1, 4.6).
- **WCAG 2.1 AA palette.** Ice Blue and Arctic Teal were darkened until text pairings reached 4.5:1 contrast. A token test checks this (Req 3.2).
- **Mobile-first layout.** A single column works down to 360px and expands on wider screens with CSS only (Req 3.8, 3.9).
- **Accessible chart.** The chart is paired with a data table containing the same numbers for screen-reader users (Req 3.6).
- **Spec-driven, test-first.** Requirements, then design, then tasks, then tests, then code. There are 13 property-based tests with fast-check: 10 in `engine/` (Properties 4 to 13) and 3 in `ui/` (Properties 1 to 3, the money, percent, and mask helpers).
- **AI safeguards and a log.** Five guard hooks in `.kiro/hooks` check prompts, shell commands, credentials, PII, and package installs. `COLLABORATION_LOG.md` records the prompts and actions behind the work (Req 16.6, 16.7).

## What I would change or add with more time

<!-- OWNER: rewrite this section in your own voice. -->

- **Lint TypeScript.** ESLint does not yet lint `.ts` and `.tsx` files because that needs `typescript-eslint`, which is not on the approved package list. Type checking runs through `tsc`.
- **Review `npm audit` findings.** `npm audit` reports vulnerabilities in dev dependencies. They need review before deployment.
- **Add a border-width token.** Border widths are not yet a design token.
- **Add CI.** Run lint, unit, Storybook, and end-to-end tests on GitHub for every pull request.
- **Export and print.** Let users save or print the schedule and results.
- **Richer chart interactions.** Tooltips, zoom, and comparing several extra-payment amounts at once.

## Phase 2

Planned, and not part of the current release (Req 13.2):

- **Biweekly payment support.** Model paying half the monthly payment every two weeks.
- **Multi-debt snowball and avalanche planning.** Plan payoff order across several debts. The engine's package boundary is designed to serve this later without changing its existing API.

## Repository layout

| Path              | Contents                                                                               |
| ----------------- | -------------------------------------------------------------------------------------- |
| `tokens/`         | Winter CSS custom properties (colors, spacing, breakpoints) and tests                  |
| `engine/`         | Pure amortization engine, with unit and property tests                                 |
| `ui/`             | Component library, Storybook stories, and component tests                              |
| `app/`            | The Vite single-page app that consumes the other packages                              |
| `scripts/`        | Spec conformance check and the token-literal lint                                      |
| `.kiro/specs/`    | Requirements, design, and tasks for the calculator                                     |
| `.kiro/steering/` | Working agreements, approved packages and scripts, review checklist, safeguards policy |
| `.kiro/hooks/`    | Repository safeguard hooks and collaboration-log hooks                                 |

## Disclaimer

Payoff amounts and savings are estimates. Verify them with your lender or servicer before making decisions (Req 15.1).
