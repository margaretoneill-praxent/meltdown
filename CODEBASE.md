# Codebase map

A quick map of the Meltdown repository: four npm workspaces (`tokens`, `engine`, `ui`, `app`), repo tooling, and the spec. It lists the main folders and key files, not every file. A repo test (`tokens/repo/codebaseMap.test.ts`) fails when a workspace or source folder is missing from this tree, or when the tree names a path that no longer exists (Req 13.3).

```
Meltdown/
├── package.json                 npm workspaces and the canonical scripts
├── eslint.config.mjs            ESLint configuration for the whole repo
├── .prettierignore              Files Prettier skips
├── .lintstagedrc.json           Staged-file checks run by the pre-commit gate
├── .husky/                      Git hooks: pre-commit, pre-merge-commit, pre-push
├── README.md                    What Meltdown is, how to run it, decisions
├── tokens/                      Winter design tokens (CSS custom properties)
│   ├── winter.css               Colors, spacing, breakpoints as CSS variables
│   ├── fonts.css                Self-hosted Brand Fonts (Fredoka, Inter)
│   ├── src/                     Typed mirrors of the CSS variables
│   │   └── index.ts             Token values exported to TypeScript
│   └── repo/                    Repo-level tests: tooling, conformance, this map
├── engine/                      Pure amortization engine (integer pennies)
│   ├── src/                     Engine source
│   │   ├── index.ts             Public API of the engine
│   │   ├── types.ts             Input, result, and error types
│   │   ├── math.ts              Penny and rate arithmetic, round-half-up
│   │   ├── schedule.ts          Month-by-month payment schedule
│   │   ├── pmi.ts               PMI termination rules (78% and midpoint)
│   │   ├── amortize.ts          Baseline and accelerated payoff runs
│   │   └── results.ts           Interest saved, fewer payments, payoff date
│   └── tests/                   Property-based tests (Properties 4 to 13)
├── ui/                          Component Library and Storybook
│   ├── .storybook/              Storybook and test-runner configuration
│   └── src/                     Components, helpers, stories, tests
│       ├── index.ts             Library entry point
│       ├── payoff-chart.ts      Separate entry for the Recharts chart
│       ├── Button.tsx           Button
│       ├── ErrorList.tsx        Error Message List
│       ├── MoneyInput.tsx       Money Input
│       ├── PercentInput.tsx     Percent Input
│       ├── MonthYearPicker.tsx  Month/Year Picker field
│       ├── MonthYearPopover.tsx Month and year calendar popover
│       ├── TabbedToolSwitcher.tsx Tabbed Tool Switcher
│       ├── YetiMascot.tsx       Yeti Mascot image
│       ├── PayoffChart.tsx      Payoff Chart (baseline vs accelerated)
│       ├── payoffChartData.ts   Chart and summary-table data builder
│       ├── liveFormat.ts        As-you-type money and percent formatting
│       ├── useMaskedInput.ts    Hook that keeps the caret in masked inputs
│       ├── mask.ts              Input masking helpers
│       ├── money.ts             Money parsing and formatting
│       ├── percent.ts           Percent parsing and formatting
│       ├── monthYear.ts         MM/YYYY helpers
│       ├── describedBy.ts       aria-describedby builder
│       ├── foundations/         Storybook pages documenting the design tokens
│       └── assets/              Yeti Reference Artwork and optimized copies
├── app/                         The Vite single-page app
│   ├── index.html               Page shell, title, favicon links
│   ├── vite.config.ts           Vite build and dev server configuration
│   ├── playwright.config.ts     End-to-end test configuration
│   ├── src/                     App source
│   │   ├── main.tsx             Entry point
│   │   ├── App.tsx              Layout: inputs, tabs, results
│   │   ├── App.css              App-level styles
│   │   ├── state/               Mortgage input state and localStorage persistence
│   │   ├── calc/                Builds engine input and formats results
│   │   └── components/          App-only components (inputs panel, tools, results)
│   ├── e2e/                     Playwright browser tests
│   └── public/                  Favicons and web app manifest
├── scripts/                     Repo scripts
│   ├── spec-conformance.sh      Merge gate: requirements traced to tests
│   ├── spec-conformance.mjs     Conformance check logic
│   ├── react-review-check.sh    Pre-commit checks ESLint lacks (onClick roles, img alt, console.log)
│   ├── lint-token-literals.sh   Pre-commit scan for rgb(), px spacing, and px media queries in code strings
│   ├── deploy.sh                Local deploy to S3 and CloudFront (clean main only, --dry-run)
│   ├── generate-favicons.mjs    Builds favicons from the yeti artwork
│   └── generate-yeti-assets.mjs Builds optimized yeti images
└── .kiro/                       Spec-driven workflow files
    ├── specs/                   Requirements, design, and tasks
    │   └── mortgage-paydown-calculator/ The calculator spec
    ├── steering/                Working agreements, packages, review checklist, safeguards
    └── hooks/                   AI safeguard and collaboration-log hooks
        └── guards/              Guard scripts for prompts, shell, credentials, PII, packages
```

## Where to start

- Engine math: `engine/src/` (`math.ts`, `schedule.ts`, `pmi.ts`, `amortize.ts`).
- Shared components: `ui/src/`. Run `npm run storybook` to browse them.
- Design tokens: `tokens/winter.css`.
- App screens and state: `app/src/` (`App.tsx`, `components/`, `state/`).
- Browser tests: `app/e2e/`.
- The spec: `.kiro/specs/mortgage-paydown-calculator/` (`requirements.md`, `design.md`, `tasks.md`).
- Commit and merge gates: `.husky/` and `scripts/`.
