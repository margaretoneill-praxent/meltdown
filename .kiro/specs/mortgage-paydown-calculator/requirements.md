# Requirements Document

## Introduction

Meltdown is a front-end-only, single-page React application that helps a user understand their mortgage payoff. The user enters their mortgage details (total monthly payment, optional breakdown components, interest rate, remaining balance) and explores two payoff acceleration tools: adding a recurring extra principal amount, or applying a one-time lump sum. For each tool the app reports interest saved, PMI payments avoided, the number of payments eliminated, and the calendar month and year the loan would be paid off.

This document states the required, testable behavior of the application, its component library, its calculation engine, and its repository tooling. Working agreements that govern how development is performed live in the project steering files rather than here, except where an agreement is mechanically enforced by a repository gate that must itself be tested.

Phase 2 (multi-debt snowball/avalanche planning, biweekly payment option) is intentionally out of scope for this document.

## Glossary

- **Meltdown App**: The single-page React application delivered by this project, including its UI and client-side logic.
- **Meltdown Repository**: The git repository containing the Meltdown App, the Component Library, spec artifacts, steering files, tests, and tooling configuration. Its primary branch is `main`.
- **Amortization Engine**: The pure client-side calculation module that schedules payments, applies extra principal and lump sums, rounds interest, and produces payoff results.
- **Start Month**: The month and year of the first payment that includes the new amount (the first extra principal payment, or the month the lump sum is applied). Payoff dates are counted forward from it, and the app passes it to the Amortization Engine as the reference month and year.
- **Penny**: The integer unit of money used internally. One penny equals one cent; all monetary amounts are stored and computed as integer pennies unless displayed.
- **Component Library**: The workspace-internal package in which shared UI components are built and tested before being imported into the Meltdown App.
- **Storybook**: The component development environment used to display, interact with, and test Component Library components.
- **Money Input**: A shared text input component for currency values with masking and currency formatting.
- **Percent Input**: A shared text input component for percentage values with masking and percentage formatting.
- **Month/Year Picker**: A shared single-field input component that displays a numeric `MM/YYYY` value, which the user can type directly (masked as they type) and/or pick from a month-and-year calendar popover opened from the same field.
- **Tabbed Tool Switcher**: A shared component that renders labeled tabs and displays only the tool component associated with the selected tab.
- **Shared Inputs Panel**: The mortgage input area rendered outside and above the Tabbed Tool Switcher, whose values feed every tab's tool.
- **Button**: The shared, general-purpose button component of the Component Library, with a single visual style, a visible solid border, and a label that the caller must always supply (there is no default label).
- **Calculate Button**: The always-enabled Button, labeled "Calculate", that triggers result computation for the active tool.
- **Brand Fonts**: The two self-hosted typefaces of the design system: Fredoka for the app title and headings, and Inter for body text, labels, inputs, and all numeric figures.
- **Error Color**: The semantic palette color used for error message text, error icons, and the border of an input in an error state.
- **Yeti Reference Artwork**: The product owner's yeti illustration stored at `ui/src/assets/yeti-reference.png`, which the Yeti Mascot displays (as optimized copies) and the favicons are generated from.
- **Total Monthly Payment**: The full amount the user pays each month, covering principal, interest, escrow, and PMI.
- **P&I Payment**: The principal-and-interest portion of the Total Monthly Payment, derived by the app as Total Monthly Payment minus Escrow minus PMI.
- **Escrow**: The optional portion of the Total Monthly Payment held for property taxes and homeowner's insurance; does not reduce the loan balance.
- **PMI**: Private mortgage insurance, an optional monthly cost included in the Total Monthly Payment until terminated per Homeowners Protection Act rules implemented by the Amortization Engine.
- **Original Home Value**: The optional appraised or purchase price of the home used to compute the loan-to-value ratio for PMI termination and the PMI request threshold.
- **Loan Term Months**: The optional original loan term in months, used exclusively for the PMI midpoint-termination rule.
- **Extra Principal**: A recurring additional amount applied to principal every month for the remaining life of the loan.
- **Lump Sum**: A one-time additional principal amount applied at the next scheduled payment.
- **Interest Saved**: The reduction in accumulated loan interest across the shortened payoff schedule, counting P&I interest only and excluding escrow and PMI costs.
- **PMI Avoided**: The total PMI payments in the baseline schedule that the accelerated schedule eliminates, with both schedules using the same automatic-termination cutoff (Requirements 8.7–8.9). It is meaningful only when a cutoff can be determined, that is, when an Original Home Value or Loan Term Months is supplied.
- **PMI Request Date**: The calendar month and year at which the balance is scheduled to reach 80 percent of the Original Home Value under the original (baseline) schedule, at which point the borrower may request PMI cancellation under the Homeowners Protection Act.
- **Accelerated PMI Request Date**: The calendar month and year at which the balance, based on the accelerated schedule's actual payments (including Extra Principal or a Lump Sum), first reaches 80 percent of the Original Home Value. The Homeowners Protection Act also allows a borrower to request cancellation on this date.
- **PMI Avoidable by Request**: The PMI the accelerated schedule would still charge after the Accelerated PMI Request Date, which the borrower could avoid by requesting cancellation on that date, assuming the servicer approves and PMI stops after that month.
- **Repository Safeguards**: The five AI-assistance guard hooks installed in this repository: prompt-injection scanning, destructive-shell blocking, credential scanning, PII scanning, and supply-chain scanning.
- **Steering Files**: The `.kiro/steering/*.md` documents that record the approved npm packages, canonical package scripts, development working agreements, and the Repository Safeguards policy.
- **Spec Conformance Check**: The automated pre-merge gate that verifies implemented behavior traces to spec requirements and their tests.
- **WCAG 2.1 AA**: The accessibility conformance level required for the app's color palette and component behavior.

## Requirements

### Requirement 1: Application Shell and Local Persistence

**User Story:** As a user, I want a fast single-page app that remembers my entries between visits without my data ever leaving my machine.

#### Acceptance Criteria

1.1 THE Meltdown App SHALL be a single-page React application with no backend API and no external data storage.

1.2 WHEN the user revisits the app, THEN THE Meltdown App SHALL restore previously entered mortgage inputs from browser localStorage.

1.3 WHEN inputs change, THE Meltdown App SHALL persist the entered mortgage inputs to browser localStorage only.

1.4 THE Meltdown App SHALL NOT transmit entered data to any network endpoint.

1.5 WHEN the browser rejects a localStorage write due to storage quota or private-browsing restrictions, THEN THE Meltdown App SHALL continue operating normally without persistence and without displaying an error to the user.

1.6 WHEN an unexpected error prevents the app from rendering, THEN THE Meltdown App SHALL show a friendly message with a Reload button instead of a blank page, and SHALL NOT send the error to any network endpoint.

### Requirement 2: Layout with Shared Inputs and Tabbed Tools

**User Story:** As a user, I want to enter my mortgage details once and then switch between the extra-principal and lump-sum tools without losing my entries.

#### Acceptance Criteria

2.1 THE Meltdown App SHALL render the Shared Inputs Panel above and outside the Tabbed Tool Switcher.

2.2 THE Shared Inputs Panel SHALL provide fields for: optional loan name, current loan balance (required), total monthly payment (required), monthly escrow amount (optional), monthly PMI amount (optional), annual interest rate (required), optional Original Home Value, optional Loan Term Months, and the Start Month.

2.3 THE Tabbed Tool Switcher SHALL present exactly two tabs: Extra Principal and Lump Sum.

2.4 WHEN a tab is selected, THEN THE Meltdown App SHALL display only the tool component associated with that tab while the Shared Inputs Panel remains visible and unchanged.

2.5 THE Meltdown App SHALL supply the Shared Inputs Panel values to both tab tool components from state held outside the tabbed area.

2.6 THE Shared Inputs Panel SHALL provide a Clear/Reset control that empties every entered input and removes persisted mortgage inputs from browser localStorage.

2.7 WHEN the user switches tabs, THEN THE Meltdown App SHALL preserve each tool's entered amount so that returning to a tab restores its prior value.

2.8 WHEN the app loads before the Calculate Button is first activated, THEN THE Meltdown App SHALL display an empty-state prompt in place of results.

2.9 THE Shared Inputs Panel SHALL present the Start Month under a section titled "Start date", with the field labeled "Start month for the new payment" and help text explaining that it is the month the extra principal or lump sum begins and that payoff dates are counted from it; the field SHALL be prefilled with the current month and year whenever no Start Month has been saved, SHALL be reset to the current month and year by the Clear/Reset control, and, if the user empties it, SHALL fall back to the current month and year when results are calculated.

2.10 THE Shared Inputs Panel SHALL label the total monthly payment field as "Total monthly payment (principal, interest, escrow, PMI)" and label the escrow and PMI fields as optional breakdowns of that total, so users clearly understand what each field represents.

### Requirement 3: Winter Design System and Responsive Layout

**User Story:** As the product owner, I want a cool blue, winter-themed, WCAG-compliant visual identity that works beautifully on any device, expressed entirely through CSS custom properties.

#### Acceptance Criteria

3.1 THE Meltdown App SHALL use a cool blue winter palette of five core colors plus two semantic colors: an Error Color and a mascot accent color for the yeti's tongue and cheeks.

3.2 THE Meltdown App SHALL apply palette colors only in combinations that satisfy WCAG 2.1 AA contrast ratios wherever text or meaningful controls appear.

3.3 THE Meltdown design system SHALL define every color, spacing, padding, and responsive breakpoint value as a CSS custom property with a winter-themed name, delivered through an imported CSS variables library shared by the app and the Component Library.

3.4 THE Meltdown App and Component Library SHALL contain no hard-coded color, padding, spacing, or breakpoint literals outside the CSS variables library.

3.5 THE Meltdown App SHALL display the happy yeti mascot using the Yeti Reference Artwork itself, as optimized raster images sized for each display size, with descriptive alternative text.

3.6 THE Meltdown App SHALL display a line chart comparing the baseline and accelerated balance trajectories over time, accompanied by a summary data table containing the same data for screen-reader accessibility.

3.7 THE Meltdown App SHALL meet WCAG 2.1 AA for keyboard operability, focus visibility, and form labeling across inputs, tabs, and the Calculate Button.

3.8 THE Meltdown App SHALL be fully operable and visually coherent at viewport widths down to 360 pixels, stacking the Shared Inputs Panel above the tabbed tools in a single-column layout on small screens.

3.9 THE Meltdown App SHALL use a fluid, mobile-first CSS layout so that the single-column small-screen layout expands gracefully to multi-column on wider viewports without JavaScript breakpoint detection.

3.10 WHEN the Calculate Button produces results, THE Meltdown App SHALL announce those results to assistive technologies via an `aria-live` region on the result display area.

3.11 THE Meltdown App and Component Library SHALL render the app title and headings in Fredoka and all other text, including labels, inputs, error messages, results, and chart text, in Inter with tabular figures for numeric values, delivering both Brand Fonts from the app's own origin with no request to any third-party font service.

3.12 THE Meltdown App and Component Library SHALL draw every border, outline, and gridline as a solid line, never dashed or dotted.

3.13 WHEN an input is in an error state, THE Component Library SHALL draw the input border in the Error Color and show each error message in the Error Color with an error icon, as separate unbulleted lines separated from the input by a spacing token gap.

3.14 WHEN an interactive control receives keyboard focus, THE Component Library SHALL show exactly one solid focus ring in palette colors, offset from the control's border.

3.15 THE Payoff Chart SHALL plot monthly balance points connected by straight line segments, end the accelerated line at its payoff month with a visible payoff dot and no text label inside the plot (the payoff month and year appear in the legend entry instead, for example "Accelerated, paid off Jun 2051", so payoff text never overlaps the lines), label the balance axis with compact currency values (for example `$240K`), place axis titles so they never overlap tick labels (the balance axis title sits above the axis, unrotated), keep horizontal-axis tick labels from overlapping vertical-axis tick labels where the axes meet, center the legend horizontally across the full width of the chart card at every viewport width, with each legend entry kept inside the card's padding, use solid gridlines, render its legend and labels in the Brand Fonts at a readable size, leave no unused vertical space below the plot, and report zero automated accessibility violations in Storybook.

3.16 WHEN results show the number of fewer payments, THE Meltdown App SHALL show the payment count (for example "137 fewer payments") at the result figure size and the years-and-months equivalent (for example "11 years, 5 months") on its own line below in body text, so the figure never wraps onto more than one line at 360 pixels wide. The result figure size SHALL scale down fluidly on viewports narrower than the small breakpoint so result figures fit inside the panel's normal padding without overflowing into it.

### Requirement 4: Component Library and Storybook

**User Story:** As the developer, I want shared components built and validated in a Storybook-backed component library before they are used by the app, so shared UI is tested once and reused.

#### Acceptance Criteria

4.1 THE Meltdown Repository SHALL maintain a Component Library in which shared UI components are implemented and tested before import into the Meltdown App.

4.2 THE Component Library SHALL provide the Money Input, Percent Input, Month/Year Picker, Tabbed Tool Switcher, Error Message List, Button, Yeti Mascot, and Payoff Chart components.

4.3 THE Meltdown Repository SHALL run Storybook for the Component Library on a port distinct from the app development server.

4.4 WHEN a component story renders, THEN Storybook SHALL demonstrate that component's formatting, masking behavior, error state, and required-field denotation where applicable.

4.5 WHEN a new UI element is needed, THEN THE Meltdown Repository SHALL classify it as a Component Library component or an app-only component in `design.md` before it is implemented.

4.6 THE Meltdown Repository SHALL implement the CSS variables library and the Component Library components, with their passing tests and Storybook stories, before implementing the Meltdown App screens that consume them.

4.7 THE Storybook SHALL include a Foundations section documenting the design tokens: color swatches with each color's name, custom property, value, and contrast ratios; a typography specimen of both Brand Fonts; the spacing and padding scale; and the responsive breakpoints, all read from the tokens package so the pages stay in sync with the CSS.

### Requirement 5: Money Input Component

**User Story:** As a user, I want currency inputs that only accept valid numeric text and always show properly formatted currency, with clear errors.

#### Acceptance Criteria

5.1 WHEN the user types into a Money Input, THE Money Input SHALL format the value as it is typed, accepting only digits and at most one decimal point with at most two decimal places, showing the leading dollar sign and comma thousands separators immediately (for example typing `1234567` shows `$1,234,567`), and keeping the cursor immediately after the last character the user entered.

5.2 WHEN a Money Input holding a value loses focus, THE Money Input SHALL display that value with a leading dollar sign, comma thousands separators, and exactly two decimal places (for example `$1,234.50`).

5.3 WHEN a Money Input holds a negative or otherwise invalid value, THEN THE Money Input SHALL enter an error state and display one or more error messages directly below the input box.

5.4 WHERE a Money Input is marked required, THE Money Input SHALL visibly denote its required status.

5.5 THE Money Input SHALL expose its current value to consumers as an integer count of Pennies.

### Requirement 6: Percent Input Component

**User Story:** As a user, I want rate inputs that accept precise decimal percentages with validation and clear errors.

#### Acceptance Criteria

6.1 WHEN the user types into a Percent Input, THE Percent Input SHALL format the value as it is typed, accepting only digits and at most one decimal point with at most four decimal places, showing a trailing percent sign immediately, and keeping the cursor immediately after the last character the user entered, before the percent sign.

6.2 WHEN a Percent Input holding a value loses focus, THE Percent Input SHALL display the entered percentage with a percent sign, preserving up to four decimal places of entered precision and trimming trailing zeros.

6.3 WHEN the entered annual interest rate is negative or greater than 30 percent, THEN THE Percent Input SHALL enter an error state and display one or more error messages directly below the input box.

6.4 THE Percent Input SHALL expose its current value to consumers as an integer scaled by ten thousand (for example, 5.125 percent is exposed as 51250).

6.5 THE Percent Input SHALL accept zero as a valid interest rate.

### Requirement 7: Month/Year Picker Component

**User Story:** As a user, I want one month and year field that I can either type into or pick from, so entering a date is quick either way.

#### Acceptance Criteria

7.1 THE Month/Year Picker SHALL render a single text field that displays its value in numeric `MM/YYYY` format, with a calendar button inside or beside that field that opens a month-and-year picker popover.

7.2 WHEN the user types into the Month/Year Picker field, THE Month/Year Picker SHALL accept only digits, insert the slash automatically after the month (for example typing `032027` shows `03/2027`), and treat a complete typed entry as equivalent to picking that month and year.

7.3 WHEN the user picks a month and year in the popover, THE Month/Year Picker SHALL fill the field with that value in `MM/YYYY` format, close the popover, and return focus to the field.

7.4 THE Month/Year Picker popover SHALL show the twelve months of one year with controls to move to the previous and next year, open on the field's current value (or the current month when empty), be fully operable by keyboard (arrow keys to move between months, Enter to pick, Escape to close), close when keyboard focus leaves the popover, and expose its month buttons with accessible names that include the month and year.

7.5 WHEN the entered or picked month/year is invalid, THEN THE Month/Year Picker SHALL enter an error state and display an error message below the field.

7.6 THE Month/Year Picker SHALL expose its current value to consumers as a `{ month: number; year: number }` object, or null when empty or invalid.

### Requirement 8: Amortization Engine Math

**User Story:** As a user, I want payoff projections that follow US mortgage rounding and PMI termination rules, so the numbers match what my servicer would produce.

#### Acceptance Criteria

8.1 THE Amortization Engine SHALL represent all monetary amounts internally as integer Pennies.

8.2 THE Meltdown App SHALL derive the P&I Payment passed to the Amortization Engine as Total Monthly Payment minus Escrow minus PMI before invoking the engine.

8.3 WHEN computing each month's interest, THE Amortization Engine SHALL calculate interest as the outstanding balance multiplied by the monthly rate and round the result to the nearest Penny using round-half-up.

8.4 THE Amortization Engine SHALL allocate the remainder of each payment after rounded interest to principal reduction.

8.5 THE Amortization Engine SHALL adjust the final payment so the ending balance is exactly zero Pennies.

8.6 THE Amortization Engine SHALL treat Escrow amounts as costs that do not reduce the loan balance.

8.7 WHERE PMI is provided, THE Amortization Engine SHALL include the PMI amount in the monthly outlay until PMI terminates.

8.8 WHEN the scheduled balance reaches 78 percent of the Original Home Value under the original amortization schedule, THEN THE Amortization Engine SHALL automatically stop including PMI in the monthly outlay.

8.9 WHEN the Loan Term Months is provided and the midpoint of that term is reached before the 78 percent threshold, THEN THE Amortization Engine SHALL terminate PMI at that midpoint.

8.10 WHEN the monthly P&I Payment does not exceed the first month's rounded interest, THEN THE Amortization Engine SHALL return an explicit insufficient-payment error result instead of producing a schedule.

8.11 WHEN the remaining balance reaches zero, THEN THE Amortization Engine SHALL stop scheduling further payments.

8.12 WHEN the Lump Sum equals or exceeds the outstanding balance, THEN THE Amortization Engine SHALL report payoff at the next scheduled payment.

8.13 WHERE PMI is provided without an Original Home Value and without a Loan Term Months, THE Amortization Engine SHALL include PMI for every scheduled payment without applying a termination cutoff.

8.14 WHEN a payoff cannot be reached within 1200 scheduled payments, THEN THE Amortization Engine SHALL return an explicit no-payoff error result instead of iterating without bound.

8.15 WHEN the Extra Principal amount is zero, THEN THE Amortization Engine SHALL produce results identical to the baseline schedule, with zero interest saved and zero fewer payments.

8.16 THE Amortization Engine SHALL be a pure function of its inputs, deriving calendar payoff dates from the supplied reference month and year rather than from the ambient system clock.

8.17 THE Amortization Engine SHALL model each payment as occurring on the first day of its scheduled month, computing that month's interest on the balance outstanding at the start of that month and reporting the payoff date as the month and year of the final payment.

8.18 THE Amortization Engine SHALL accept a zero interest rate as valid and produce a schedule in which every month's interest is zero Pennies and each full payment reduces the principal by the full P&I Payment amount.

### Requirement 9: Extra Principal Tool

**User Story:** As a user, I want to see how a recurring extra principal payment shortens my loan and saves interest.

#### Acceptance Criteria

9.1 THE Extra Principal tool SHALL provide a Money Input for the recurring additional monthly principal amount, and that amount SHALL be restricted to non-negative values.

9.2 WHEN the Calculate Button is activated with valid inputs, THE Extra Principal tool SHALL display the Interest Saved and, where PMI would be eliminated earlier by the acceleration and a PMI cutoff can be determined (Requirement 11.6), the PMI Avoided.

9.3 WHEN the Calculate Button is activated with valid inputs, THE Extra Principal tool SHALL display the number of fewer payments expressed in both months and years, and the calendar month and year in which the loan would be paid off.

9.4 WHEN the Calculate Button is activated while any required input is empty or any input is in an error state, THEN the active tool SHALL display a warning message beginning "Please correct the required inputs" while leaving the Calculate Button enabled, and THE Meltdown App SHALL move keyboard focus to the first field in error, in page order (the Shared Inputs Panel from top to bottom, then the active tool's amount field); the warning itself SHALL NOT take focus.

9.5 THE Calculate Button SHALL remain enabled at all times.

9.6 WHEN the Calculate Button is activated while a required input is empty, THEN that input SHALL enter its error state and show its own error message below it ("Enter the current loan balance.", "Enter your total monthly payment.", or "Enter the annual interest rate."); WHEN escrow plus PMI equals or exceeds the total monthly payment, THEN the Total monthly payment field SHALL show the error "Escrow plus PMI can't equal or exceed your total monthly payment."; these Calculate-triggered errors SHALL NOT appear before the first Calculate, and each SHALL clear as soon as the user corrects that field.

### Requirement 10: Lump Sum Tool

**User Story:** As a user, I want to see the effect of applying a one-time lump sum to my principal.

#### Acceptance Criteria

10.1 THE Lump Sum tool SHALL provide a Money Input for a one-time additional principal amount, and that amount SHALL be restricted to non-negative values.

10.2 THE Amortization Engine SHALL apply the Lump Sum to principal at the next scheduled payment.

10.3 WHEN the Calculate Button is activated with valid inputs, THE Lump Sum tool SHALL display the Interest Saved, the PMI Avoided where applicable (subject to Requirement 11.6), the number of fewer payments expressed in both months and years, and the calendar month and year in which the loan would be paid off.

### Requirement 11: PMI Request Date Display

**User Story:** As a user with PMI, I want to know the earliest date I can ask my servicer to cancel PMI, so I can plan ahead.

#### Acceptance Criteria

11.1 WHEN PMI is non-zero and an Original Home Value is provided and the current balance exceeds 80 percent of that value, THEN THE Meltdown App SHALL display the PMI Request Date alongside the standard PMI auto-termination date in the results area.

11.2 WHEN PMI is zero or absent, or when no Original Home Value is provided, THEN THE Meltdown App SHALL not display a PMI Request Date.

11.3 THE Amortization Engine SHALL compute the Accelerated PMI Request Date from the accelerated schedule, as the first month whose ending balance is at or below 80 percent of the Original Home Value, whenever PMI is non-zero, an Original Home Value is provided, and the starting balance exceeds 80 percent of that value.

11.4 WHEN the Accelerated PMI Request Date is earlier than the PMI Request Date, THEN THE Meltdown App SHALL display it with the number of months it is sooner, for example "With your extra payments, you can ask your servicer to cancel PMI starting Mar 2029, 26 months sooner than your original schedule."

11.5 THE Amortization Engine SHALL compute the PMI Avoidable by Request as the sum of the accelerated schedule's PMI charges in the months after the Accelerated PMI Request Date, and WHEN that amount is greater than zero, THE Meltdown App SHALL display it as a separately labeled figure with the note "Cancellation requires a written request to your servicer and the servicer's approval."

11.6 WHEN PMI is non-zero and neither an Original Home Value nor Loan Term Months is provided, THEN THE Meltdown App SHALL NOT display a PMI Avoided figure, and SHALL instead display the note "Add your original home value to see how much PMI you could save."

### Requirement 12: Branding and Favicon

**User Story:** As the product owner, I want the app to present the Meltdown brand with a recognizable yeti favicon across browser tabs and device home screens.

#### Acceptance Criteria

12.1 THE Meltdown App SHALL display "Meltdown" as its page title in the browser tab.

12.2 THE Meltdown App SHALL provide a favicon depicting the yeti character in sizes suitable for browser tabs and mobile home-screen bookmarks (at minimum 32×32 and 180×180 pixels).

12.3 THE Meltdown App SHALL include a web app manifest linking the yeti favicon so the app can be added to a mobile home screen with the Meltdown name and icon.

### Requirement 13: README

**User Story:** As a developer or evaluator, I want a README that explains what was built, why, how to run it, and what decisions were made.

#### Acceptance Criteria

13.1 THE Meltdown Repository SHALL contain a `README.md` at the root that includes sections covering: what Meltdown is and what problem it solves for the user; the APIs or libraries integrated and how they serve the product; how to run the app locally including the development server command and a link to any live deployment; the product and technical decisions made and the reasoning behind them; and what the author would change or add with more time.

13.2 THE README SHALL note biweekly payment support and multi-debt snowball/avalanche planning as planned Phase 2 additions.

13.3 THE Meltdown Repository SHALL contain a `CODEBASE.md` beside `README.md`, linked from the README, with an annotated directory tree showing every workspace and its main source folders and files with a one-line purpose for each, and an automated test SHALL fail whenever a workspace or source folder exists that the tree does not list.

### Requirement 14: PII Protection

**User Story:** As the product owner, I want absolute assurance that no personally identifiable information is accepted or stored anywhere in the app.

#### Acceptance Criteria

14.1 THE Meltdown App SHALL NOT accept or store personally identifiable information in any input or persistence layer.

14.2 WHEN the optional loan name input contains five or more consecutive digit characters, THEN THE Meltdown App SHALL reject the value, show an error message explaining that account numbers must not be entered, and refuse to persist that value to localStorage.

14.3 THE Meltdown App localStorage payload SHALL contain only scrubbed, non-sensitive mortgage input fields.

### Requirement 15: Disclosure

**User Story:** As a user, I want a visible disclaimer so I understand these results are estimates.

#### Acceptance Criteria

15.1 THE Meltdown App SHALL display a disclosure statement stating that payoff amounts and savings are estimates and should be verified with the user's lender or servicer.

### Requirement 16: Tooling, Scripts, and Repository Guards

**User Story:** As the developer, I want one-command dev workflows and automated quality gates wired into git and the AI toolchain, so the working agreements are enforced mechanically rather than by memory.

#### Acceptance Criteria

16.1 THE Meltdown Repository SHALL provide a package script that starts the app in local development mode with change detection and hot reload.

16.2 THE Meltdown Repository SHALL provide a package script that starts Storybook on a port different from the app development server.

16.3 THE Meltdown Repository SHALL document the approved npm packages and canonical package scripts in its Steering Files.

16.4 WHEN a commit is made, THEN THE Meltdown Repository SHALL run the pre-commit gate that applies the React code review checklist, linting, the unit test suite, and the end-to-end browser test suite, and block the commit when that gate fails.

16.5 WHEN a branch is merged toward `main`, THEN THE Meltdown Repository SHALL run the Spec Conformance Check verifying that each implemented requirement traces to spec artifacts and passing tests, and block the merge when the check fails.

16.6 WHEN a prompt is submitted that contains prompt-injection patterns, THEN THE Repository Safeguards SHALL flag or block that prompt.

16.7 WHEN a destructive shell command, credential-bearing command, or unvetted package install is attempted, THEN THE Repository Safeguards SHALL block or flag that command.

16.8 THE Meltdown Repository SHALL include unit tests for the Amortization Engine and Component Library components, Storybook interaction and visual tests for Component Library components, and end-to-end browser tests exercising the Meltdown App UI as rendered in a browser.

16.9 THE Meltdown Repository SHALL provide root package scripts that build the static Storybook (`storybook:build`) and run every story's interaction tests and snapshots against a running Storybook (`storybook:test`).

16.10 THE Meltdown Repository's `lint` script SHALL lint every TypeScript and TSX source file in the `tokens`, `engine`, `ui`, and `app` workspaces, and in `scripts`, with the typescript-eslint recommended rules and the React Hooks rules (`react-hooks/rules-of-hooks` and `react-hooks/exhaustive-deps`) reported as errors, while keeping the existing design-token literal rules, and SHALL exit non-zero when any violation is found.

16.11 WHEN a commit is made, THEN the pre-commit gate SHALL also run a strict TypeScript type check (`tsc --noEmit`) for every workspace and block the commit when any workspace has a type error.

### Requirement 17: Deployment from the Developer's Machine

**User Story:** As the product owner, I want one command that safely builds and deploys the app from my own machine to AWS, so releases are repeatable and the live site never receives untested or uncommitted code.

#### Acceptance Criteria

17.1 THE Meltdown Repository SHALL provide a root `build` script that produces the production build of the Meltdown App in `app/dist`.

17.2 THE Meltdown Repository SHALL provide a root `deploy` script, run from the developer's machine using the local AWS CLI profile `meltdown-deploy`, that uploads `app/dist` to the S3 bucket `meltdown-app-mao` with deletion of removed files and then invalidates every path on the CloudFront distribution `E1HXBV75LT0161`.

17.3 WHEN the `deploy` script runs, THEN it SHALL stop before uploading anything unless the current branch is `main`, the working tree has no uncommitted changes other than to the three tracking files that tools rewrite automatically (`COLLABORATION_LOG.md`, `.kiro/specs/*/tasks.md`, and `.kiro/specs/*/tasks.meta.json`), lint, the type check, and the unit test suites pass, the build succeeds, and `app/dist/index.html` exists.

17.4 THE `deploy` script SHALL upload hashed build assets with a long-lived immutable cache header and upload `index.html`, the web app manifest, and the favicons with a no-cache header, so visitors receive a new release immediately after deployment.

17.5 THE Meltdown Repository SHALL NOT contain AWS access keys or other AWS credentials, SHALL reference AWS only by profile name, bucket name, and distribution ID, and SHALL NOT deploy from continuous integration.
