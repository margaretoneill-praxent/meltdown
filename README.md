# Meltdown

A front-end-only mortgage payoff calculator with a winter yeti theme. Enter your mortgage once, then see what happens if you pay extra principal every month or make a one-time lump sum payment.

Live demo: [https://da0fgxad3lue8.cloudfront.net](https://da0fgxad3lue8.cloudfront.net)

## What I built and why

I built this tool because it is something I look at everytime I'm paying monthly bills. I can't wait for the day when we are debt free, so exploring extra payments to make that day come faster is helpful for long range planning.

Many homeowners wonder whether an extra $200 a month, or a bonus applied once, is worth it. Lender statements rarely answer that. Meltdown answers it for one mortgage at a time.

The user is a homeowner with a current mortgage balance who wants a quick, private estimate. They enter their balance, total monthly payment, and interest rate. Optional fields (escrow, PMI, home value, loan term) refine the result, and the start month (prefilled with the current month) sets when the new payment begins. Meltdown then offers two tools:

- **Extra Principal:** a recurring extra amount applied every month.
- **Lump Sum:** a one-time amount applied at the next payment.

For each tool it reports:

- interest saved,
- payments eliminated, in months and years,
- the month and year the loan would be paid off,
- PMI payments avoided, when PMI applies and a home value or loan term is entered (otherwise the app asks for the home value instead of guessing),
- the PMI request date (80% of home value) and the PMI auto-termination date, when they apply,
- the earlier date you could ask your servicer to cancel PMI because of the extra payments, and the PMI you could avoid by making that request.

A line chart compares the baseline and accelerated balances, and a yeti mascot keeps the page friendly.

## APIs and libraries

### External APIs

There are none. Meltdown has no backend and makes no network calls with user data. This is deliberate: mortgage figures never leave the browser (Req 1.1, 1.4).
For this project, I wanted to focus on the FE and a separate design library instead of integrating external APIs.

### Browser APIs

| API                         | How it serves the product                                                                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `localStorage`              | Restores your entries on the next visit. Every read and write is wrapped in try/catch, so if storage is blocked or full the app keeps working silently. |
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
| Recharts                                                      | The balance trajectory line chart, loaded only after the first Calculate                       |
| Fontsource (`@fontsource-variable/fredoka`, `/inter`)         | Self-hosted Brand Fonts: Fredoka for headings, Inter for text and figures                      |
| Storybook (+ react-vite, essentials, a11y, test, test-runner) | Builds and tests each shared component on its own, with accessibility checks and DOM snapshots |
| Vitest, Testing Library, jsdom                                | Unit and component tests                                                                       |
| fast-check                                                    | Property-based tests for the engine and the input mask and format helpers                      |
| Playwright                                                    | End-to-end tests in a real browser                                                             |
| ESLint, `typescript-eslint`, `eslint-plugin-react-hooks`      | Linting for CSS, JS, TS, and TSX, including the React Hooks rules and the design-token rules   |
| Prettier, husky, lint-staged                                  | Formatting and the pre-commit gate                                                             |

## Running it locally

### Prerequisites

Node 20 or later (`engines` in the root `package.json`) and npm.

### Setup

```sh
npm install
```

### Scripts

Run these from the repository root.

| Command                   | What it does                                                                   |
| ------------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`             | Starts the app with hot reload at http://localhost:5173                        |
| `npm run build`           | Builds the production app into `app/dist`                                      |
| `npm run deploy`          | Deploys `app/dist` to S3 and CloudFront (see Deploy below)                     |
| `npm run storybook`       | Starts Storybook for the component library at http://localhost:6006            |
| `npm run storybook:build` | Builds the static Storybook                                                    |
| `npm run storybook:test`  | Runs every story's interaction tests and snapshots against a running Storybook |
| `npm run test:unit`       | Runs the unit and property tests in every workspace                            |
| `npm run test:e2e`        | Runs the Playwright browser tests for the app                                  |
| `npm run lint`            | Runs ESLint on CSS, JS, TS, and TSX                                            |
| `npm run typecheck`       | Runs `tsc --noEmit` in every workspace                                         |
| `npm run format`          | Checks formatting with Prettier (`npx prettier --write .` fixes it)            |

### Storybook test runner

With Storybook running (`npm run storybook`), in a second terminal:

```sh
npm run storybook:test
```

Playwright browsers may need a one-time install: `npx playwright install chromium`.

### Deploy

Deploying needs AWS CLI v2 and a local AWS CLI profile named `meltdown-deploy`. Run the preview first, then the real deploy:

```sh
npm run deploy -- --dry-run
npm run deploy
```

The clean-tree check ignores only the three tracking files that tools rewrite on their own: `COLLABORATION_LOG.md`, `.kiro/specs/*/tasks.md`, and `.kiro/specs/*/tasks.meta.json`. Any other modified, staged, or untracked file blocks the deploy. The script only deploys a `main` with a clean tree (apart from those files) that passes lint, the type check, and the unit tests, then builds, uploads to S3, and invalidates CloudFront. Credentials stay in `~/.aws` and never in the repo. Deploys run from this machine only, never from CI (Req 17.2 to 17.5).

### Merge gate

`bash scripts/spec-conformance.sh --run-tests` checks that every requirement is traced by a test, then runs the unit and end-to-end suites. The `pre-merge-commit` hook runs it on merges, and the `pre-push` hook runs it for pushes to `main`. Once the repo is on GitHub, CI would run the same command.

## Product decisions

The app is designed so you can take your current monthly mortgage statement and enter the data off of it.

- **Total monthly payment is the input.** People tend to think in the full payment, so the app asks for it and derives principal and interest as total minus escrow minus PMI. Labels name every component so nobody enters the wrong figure (Req 2.2, 2.10, 8.2).
- **Integer pennies and exact rounding.** All money is integer cents. Monthly interest uses BigInt arithmetic with round-half-up, matching how servicers build schedules, and the final payment closes the balance at exactly zero (Req 8.1 to 8.5).
- **PMI follows the Homeowners Protection Act.** PMI stops at 78% of original home value on the original schedule, or at the loan-term midpoint if that comes first. The 80% request date is shown only when PMI is present, a home value is entered, and the balance is still above 80% (Req 8.7 to 8.9, 11.1, 11.2). Extra payments don't move the automatic 78% date, but the law also lets a borrower request cancellation once the actual balance reaches 80%. So the app shows that earlier request date and the PMI you could avoid by asking, noting that it needs a written request and the servicer's approval (Req 11.3 to 11.5). Without a home value or loan term the app can't know when PMI ends, so it asks for the home value instead of showing an inflated savings figure (Req 11.6).
- **Zero-percent loans are valid.** Every month's interest is zero (Req 6.5, 8.18).
- **No backend, no PII.** Data stays in the browser. The loan name rejects five or more consecutive digits so an account number cannot be entered or saved (Req 14.1 to 14.3).
- **Calculate is always enabled.** If a required input is missing or invalid, the button stays enabled. Each field in error shows its own message, focus jumps to the first one, and a "Please correct the required inputs" summary appears near the button (Req 9.4 to 9.6).
- **Fields format as you type.** Money fields show `$1,234,567` and rate fields show `6.125%` while you type, with the cursor kept in place. The start month is one `MM/YYYY` field you can type into or pick from a calendar (Req 5.1, 6.1, 7.1 to 7.6).
- **A friendly error screen.** If something unexpected breaks, the app shows the yeti, a short explanation, and a Reload button instead of a blank page. It sends nothing anywhere (Req 1.6).
- **A small first download.** The chart library loads only after the first Calculate, which cuts the initial download from about 196 kB to 84 kB gzipped (Req 3.6).
- **Component library first.** Shared components were built, tested, and given Storybook stories before the app screens that use them (Req 4.1, 4.6).
- **WCAG 2.1 AA palette.** Ice Blue and Arctic Teal were darkened until text pairings reached 4.5:1 contrast. A token test checks this (Req 3.2).
- **Mobile-first layout.** A single column works down to 360px and expands on wider screens with CSS only (Req 3.8, 3.9).
- **Accessible chart.** The chart is paired with a data table containing the same numbers for screen-reader users (Req 3.6).
- **Spec-driven, test-first.** Requirements, then design, then tasks, then tests, then code. There are 17 property-based tests with fast-check: 11 in `engine/` (Properties 4 to 13 and 17, the amortization and PMI rules) and 6 in `ui/` (Properties 1 to 3 and 14 to 16, the mask, money, percent, live-formatting, and month/year helpers).
- **Commit and merge gates.** Every commit runs ESLint (including TypeScript and the React Hooks rules), a strict type check, formatting, the unit suites, and the browser tests. Merges and pushes to `main` also check that every requirement is traced to a passing test (Req 16.4, 16.5, 16.10, 16.11).
- **AI safeguards and a log.** Five guard hooks in `.kiro/hooks` check prompts, shell commands, credentials, PII, and package installs. `COLLABORATION_LOG.md` records the prompts and actions behind the work (Req 16.6, 16.7).

## What I would change or add with more time

- **Add a bi-weekly payoff**
- **Add animation of the Yeti with snowballs**
- **Add the ability to enter multiple debts and explore which should be paid off first to excelerate financial freedom**
- **Add an AI reader, so you could upload your mortgage statement and the LLM would find all the required inputs**
- **Add bank links to pull your mortgage info directly from your bank - but comes with security issues**
- **Add CI.** Run lint, unit, Storybook, and end-to-end tests on GitHub for every pull request.
- **Export and print.** Let users save or print the schedule and results.
- **Richer chart interactions.** Tooltips, zoom, and comparing several extra-payment amounts at once.

## Phase 2 (planned)

Planned, and not part of the current release (Req 13.2):

- **Biweekly payment support.** Model paying half the monthly payment every two weeks.
- **Multi-debt snowball and avalanche planning.** Plan payoff order across several debts. The engine's package boundary is designed to serve this later without changing its existing API.

## Repository layout

See [CODEBASE.md](CODEBASE.md) for an annotated map of every workspace and folder.

## Disclaimer

Payoff amounts and savings are estimates. Verify them with your lender or servicer before making decisions (Req 15.1).
