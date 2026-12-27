# Approved Packages and Canonical Scripts

This file is the single source of truth for the npm packages approved for use in the Meltdown repository and for the canonical package scripts every workspace uses. **No package outside this list may be installed, and no script outside this set may be added to a workspace `package.json`, until this file is updated first.** Amendments follow the working agreements: propose the change, record the reason and the requirement it serves here, then install.

## Approved npm packages

Runtime:

| Package            | Workspace  | Purpose                                                                                          |
| ------------------ | ---------- | ------------------------------------------------------------------------------------------------ |
| `react` (19.x)     | app, ui    | UI runtime for the single-page Meltdown App and the Component Library                            |
| `react-dom` (19.x) | app        | DOM rendering for the Vite SPA                                                                   |
| `recharts`         | ui         | Line chart comparing baseline and accelerated balance trajectories in the Payoff Chart component |
| `typescript`       | root (dev) | Language and type-checking across all workspaces                                                 |

Build and development:

| Package                | Workspace | Purpose                                                     |
| ---------------------- | --------- | ----------------------------------------------------------- |
| `vite`                 | app, ui   | Dev server with hot reload for the app and component builds |
| `@vitejs/plugin-react` | app       | React fast-refresh wiring for Vite                          |

Test:

| Package                       | Workspace               | Purpose                                                                                    |
| ----------------------------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| `vitest`                      | tokens, engine, ui, app | Unit and property test runner                                                              |
| `@testing-library/react`      | ui, app                 | Component behavior tests (RTL)                                                             |
| `@testing-library/dom`        | ui, app                 | RTL peer dependency for queries and events                                                 |
| `@testing-library/user-event` | ui, app                 | User-interaction tests for inputs, tabs, and Calculate                                     |
| `@testing-library/jest-dom`   | ui, app                 | DOM assertions used by component tests                                                     |
| `jsdom`                       | ui, app                 | DOM environment for Vitest component tests                                                 |
| `fast-check`                  | engine, ui              | Property-based tests for the engine and mask/format helpers (≥100 iterations per property) |
| `playwright`                  | app                     | End-to-end browser tests against the running Vite app                                      |
| `@playwright/test`            | app                     | Playwright test harness and config                                                         |

Component development:

| Package                       | Workspace | Purpose                                                                                         |
| ----------------------------- | --------- | ----------------------------------------------------------------------------------------------- |
| `storybook`                   | ui        | Component development environment for the Component Library                                     |
| `@storybook/react-vite`       | ui        | Storybook builder for React + Vite                                                              |
| `@storybook/test`             | ui        | Interaction tests inside stories                                                                |
| `@storybook/test-runner`      | ui        | Headless runner executing stories as tests, including visual snapshots                          |
| `@storybook/addon-essentials` | ui        | Controls, actions, viewport, and docs for the Component Library stories (Requirements 4.2, 4.3) |
| `@storybook/addon-a11y`       | ui        | Automated accessibility checks in stories, backing the WCAG 2.1 AA requirements 3.2 and 3.7     |

Fonts:

| Package                        | Workspace | Purpose                                                                                             |
| ------------------------------ | --------- | --------------------------------------------------------------------------------------------------- |
| `@fontsource-variable/fredoka` | tokens    | Self-hosted Brand Fonts: Fredoka for title and headings, Inter for body text and figures (Req 3.11) |
| `@fontsource-variable/inter`   | tokens    | Self-hosted Brand Fonts: Fredoka for title and headings, Inter for body text and figures (Req 3.11) |

Quality and gates:

| Package                     | Workspace | Purpose                                                                  |
| --------------------------- | --------- | ------------------------------------------------------------------------ |
| `husky`                     | root      | Git hooks hosting the pre-commit gate                                    |
| `lint-staged`               | root      | Scoped lint/format on staged files inside the pre-commit gate            |
| `eslint`                    | root      | Static analysis across all workspaces                                    |
| `prettier`                  | root      | Formatting check applied by the `format` script                          |
| `typescript-eslint`         | root      | Lint TS/TSX with recommended rules and the React Hooks rules (Req 16.10) |
| `eslint-plugin-react-hooks` | root      | Lint TS/TSX with recommended rules and the React Hooks rules (Req 16.10) |

`eslint-plugin-jsx-a11y` was deliberately not approved by the product owner and must not be installed.

Type-only peers (recorded when installed):

| Package            | Workspace | Purpose                                            |
| ------------------ | --------- | -------------------------------------------------- |
| `@types/react`     | app, ui   | Type declarations for `react` (type-only peer)     |
| `@types/react-dom` | app, ui   | Type declarations for `react-dom` (type-only peer) |

Transitive dependencies pulled in by these packages are acceptable; they are not separate approvals. Type-only peer packages required by the approved list (for example `@types/react`) may be added as needed for compilation, and are recorded here when installed. Nothing else is permitted without amending this file.

## Canonical package scripts

The root `package.json` defines the canonical scripts; workspaces may define same-named scripts that the root scripts delegate to. These names are fixed (`dev`, `build`, `deploy`, `storybook`, `storybook:build`, `storybook:test`, `test:unit`, `test:e2e`, `typecheck`, `lint`, `format`, `prepare`):

| Script            | Command shape                             | What it does                                                                                                                                                                                                                            |
| ----------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dev`             | `npm run dev -w @meltdown/app`            | Starts the app in local development mode with change detection and hot reload via Vite (Requirement 16.1).                                                                                                                              |
| `build`           | `npm run build -w @meltdown/app`          | Type-checks and builds the production app into `app/dist` (Requirement 17.1).                                                                                                                                                           |
| `deploy`          | `bash scripts/deploy.sh`                  | Deploys `app/dist` to S3 and invalidates CloudFront with the local AWS CLI profile `meltdown-deploy`; `-- --dry-run` previews. Refuses unless on a clean `main` with lint, typecheck, and unit tests green (Requirements 17.2 to 17.5). |
| `storybook`       | `npm run storybook -w @meltdown/ui`       | Starts Storybook for the Component Library on a port distinct from the app dev server (app defaults to 5173, Storybook to 6006) (Requirement 16.2).                                                                                     |
| `storybook:build` | `npm run build-storybook -w @meltdown/ui` | Builds the static Storybook for the Component Library (Requirement 16.9).                                                                                                                                                               |
| `storybook:test`  | `npm run test-storybook -w @meltdown/ui`  | Runs the Storybook test runner (`test-storybook --url http://localhost:6006`) against a running Storybook on port 6006 (Requirement 16.9). The `test-storybook` script is a ui workspace delegate script.                               |
| `test:unit`       | `npm run test:unit -ws --if-present`      | Runs every workspace's unit and property suites (Vitest, fast-check), non-watch, exiting nonzero on failure (Requirement 16.8).                                                                                                         |
| `test:e2e`        | `npm run test:e2e -w @meltdown/app`       | Runs the Playwright end-to-end browser suite against the app as rendered in a browser (Requirement 16.8).                                                                                                                               |
| `typecheck`       | `npm run typecheck -ws --if-present`      | Runs `tsc --noEmit` in every workspace (tokens, engine, ui, app); exits nonzero on any type error (Requirement 16.11).                                                                                                                  |
| `lint`            | `eslint .`                                | Static analysis across the whole workspace tree; part of the pre-commit gate (Requirement 16.4).                                                                                                                                        |
| `format`          | `prettier --check .`                      | Formatting check; write-mode runs (`prettier --write`) are a local convenience, never a script that relaxes the check.                                                                                                                  |
| `prepare`         | `husky`                                   | Installs git hooks so the pre-commit gate is active after `npm install`.                                                                                                                                                                |

System tools (not npm packages): the AWS CLI v2 is installed outside npm and is used only by `scripts/deploy.sh`. The deploy runs only from the product owner's machine, never from CI, and no AWS credentials live in the repository (Requirement 17.5).

Rules:

- The pre-commit gate (husky + lint-staged) applies the React code review checklist defined in `.kiro/steering/react-code-review.md`, plus ESLint/Prettier, `typecheck` (run right after `lint`), `test:unit`, and `test:e2e`, and blocks the commit when any leg fails (Requirement 16.4).
- The pre-merge Spec Conformance Check (`scripts/spec-conformance.sh`) verifies each implemented requirement traces to spec artifacts and passing tests, and blocks merges toward `main` on gaps (Requirement 16.5).
- No workspace invents script aliases for these entry points; CI, hooks, and documentation reference only the canonical names.
