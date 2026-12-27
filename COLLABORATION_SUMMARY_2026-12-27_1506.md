# Meltdown: How It Was Built With Kiro, Spec First

Meltdown is a client-only React 19 mortgage paydown calculator. It lives in an npm-workspaces repository with four packages (`tokens`, `engine`, `ui`, `app`) and is deployed to S3 and CloudFront at https://da0fgxad3lue8.cloudfront.net. Margaret, the product owner, built it with Kiro using a spec-first flow: requirements, then design, then tasks, then tests, then code.

This file is a curated summary of `COLLABORATION_LOG.md`. That log is a dense, hook-generated record that is mostly tool calls, and it remains the full raw record. Only her prompts and the substance of Kiro's work are kept here. Her prompts have spelling and grammar fixed with the intent unchanged. The log records Kiro's actions (files edited, commands run, commits made) but only two of Kiro's written replies, so each "Kiro response" below is reconstructed from those actions and from commit messages. Dates and times are the log's timestamps.

## The original statement (reconstructed)

Her opening brief was long and was lost before the collaboration-log hook was active. The log (lines 5 to 20) only holds a backfilled summary of it, written afterward. The two entries below are that reconstruction, not her original words. When she asked later whether Kiro still had the original prompt, Kiro could not recover it and she chose to leave it.

_2026-12-26, around 13:10 (backfilled)_

**Margaret asked/stated:** [Reconstructed] Set up a Kiro hook to capture session context and collaboration history automatically, saved to a single file in the Meltdown folder. Then start a new app using spec-driven development.

**Kiro response:** Wrote `.kiro/hooks/collab_log_capture.py` and three hook definitions: prompt capture on UserPromptSubmit, key-action capture on PostToolUse for mutating tools, and a turn-end marker on Stop. It tested all three event formats with sample payloads, then reset the log to its header.

_2026-12-26, around 13:20 (backfilled)_

**Margaret asked/stated:** [Reconstructed] Begin the mortgage payoff calculator with strict working agreements: spec-first, tests-first, and spec and test changes before code. The math uses pennies as integers. There is a shared component library with Storybook and a winter-palette CSS variables library. Commit messages stay under 2000 characters and reference requirement numbers. The component library and variables come before app code. PII is never entered or stored. The app has a disclaimer footer, a shared inputs panel with an always-enabled Calculate button, and an always-shown tab tool switcher. Money and percent inputs have masking, formatting, error states, input errors below the box, and required-field denotation.

**Kiro response:** Researched PMI termination under the Homeowners Protection Act (80% on request, 78% automatic, and the midpoint of the amortization schedule) and US mortgage interest rounding (round each month to the cent, with the final payment absorbing the remainder). It inspected the installed AI safeguard hook suite and the react-code-review skill, created the spec configuration, and drafted `requirements.md`. It then format-validated the file and repaired the user-story label warnings.

## Phase 1: Requirements

_2026-12-26, around 13:30 to 13:50 (backfilled)_

**Margaret asked/stated:** [Three backfilled prompts] Move the process agreements into steering files, so requirements hold only testable system behavior. Fold in the build order (library before app code), the amortization happy and unhappy paths, tests written first, and pre-commit gates covering lint, unit, and end-to-end tests. Add a clear/reset control, tab-state preservation, and an empty state. Define interest saved as principal-and-interest interest only, and keep localStorage schema versioning out for now.

**Kiro response:** Restructured `requirements.md`. Governance content moved to steering files, references to the Praxent Guard hooks became a generic "Repository Safeguards", and requirements were renumbered 1 to 13. It added the accessibility operability criterion (3.7), the library-first build order (4.6), the amortization edge paths (7.9 to 7.15), the tests-first wording, and the pre-commit scope. It also added the reset, tab-state, and empty-state criteria and an Interest Saved glossary term.

_2026-12-26, around 13:55 (backfilled)_

**Margaret asked/stated:** [Backfilled] Confirm how PMI is handled without a home value, the reference month/year and payment-timing assumptions, and drop the standalone test-coverage requirement in favor of folding test-suite composition into the tooling requirement.

**Kiro response:** Added PMI midpoint-only termination when there is no home value (7.12), a default reference date supplied by the app layer (2.9), and first-of-month payment timing with payoff-date reporting (7.16). It deleted the test-coverage requirement and merged its suite-composition criterion into the tooling requirement. Requirements 1 to 12 were format-valid afterward.

_2026-12-26, around 14:55_

**Margaret asked/stated:** How do I reload the session so the hooks work without losing context?

**Kiro response:** Advised refreshing the Agent Hooks view and then reloading the window, which preserves context, and avoiding new-session resets. It noted that the results-view decision (yeti mascot, payoff chart, or both) was still open before `design.md` could be drafted.

_2026-12-26 14:57_

**Margaret asked/stated:** I did option 2. Can you check COLLABORATION_LOG.md and true it up?

**Kiro response:** Updated the log with the backfilled history and wrote the first draft of `design.md`.

_2026-12-26 15:05_

**Margaret asked/stated:** [Quoted a design line saying the mascot and chart were optional behind feature flags.] The mascot isn't optional. I want it in the designs, and the same for the chart. Neither is optional. Update the Mermaid diagram too.

**Kiro response:** Removed the feature-flag language and made the Yeti Mascot and the payoff chart required. It updated `requirements.md`, `design.md` (including the Mermaid diagram), and `tasks.md`.

_2026-12-26 15:08_

**Margaret asked/stated:** Where are the tasks for copying the Claude praxent-guard hooks into Kiro? That was supposed to be part of the original setup. Did it get lost?

**Kiro response:** Recovered the omission and added the hook port tasks (1.3 and 1.4) to `tasks.md`.

_2026-12-26 15:11_

**Margaret asked/stated:** What am I forgetting to make this a successful app?

**Kiro response:** Gave a numbered list of 13 gaps and proposals. The next prompt answers them.

_2026-12-26 15:22_

**Margaret asked/stated:** [Answering the numbered list item by item.]

1. Yes, make it responsive down to mobile size. That has to be in the original CSS setup, because I am going to deploy this and want it to look good on a phone.
2. A checkbox for "requesting to drop PMI at 80%" would be nice, but show it only when more than 78% is still owed and PMI is non-null and non-zero.
3. Yes, add the PMI cost avoided, when PMI is non-null and non-zero.
4. Yes, add the chart data table.
5. Yes, add the `aria-live` announcement.
6. Yes, make those storage adjustments. If the data is not saved locally, it is still kept in the SPA and just reloads with nothing, right?
7. Yes, the labels need to be clear. Users may enter the total payment instead of breaking it into interest, escrow, and so on, and we need to handle both. If escrow is zero, do we show a warning? We would also need the loan length and inception date, and we did not account for those, since we only handle the remaining balance. That should be fine, but let's discuss.
8. Yes, I like the native month/year picker, but typing "mm/yyyy" should also be accepted.
9. Accept a zero percent rate.
10. Given the name "Meltdown" and the yeti, add branding with favicons: a cute smiley yeti.
11. There must be a README. See the attached image for the required sections. More are fine.
12. Later.
13. Add bi-weekly payments as a phase 2 item in the README.

**Kiro response:** Folded the answers into the spec: mobile-first responsive layout in the base CSS, the PMI request-at-80% checkbox with her display conditions, PMI cost avoided, the chart data table, `aria-live` results, storage fallback behavior, a month/year picker that also accepts typing, 0% rates, yeti branding with favicons, a required README, and a phase 2 note for bi-weekly payments.

_2026-12-26 15:24_

**Margaret asked/stated:** I concur with your suggestion.

**Kiro response:** Applied its proposal on the open payment-breakdown question (item 7) to `requirements.md`, `design.md`, and `tasks.md`.

## Phase 2: Learning the Kiro workflow and running the tasks (sections 1 to 5)

_2026-12-26 15:30_

**Margaret asked/stated:** I'm new to Kiro. I think we are ready to start the tasks. What is the workflow?

**Kiro response:** Explained the task workflow (the log does not keep the reply text). It then began executing: it ran `git init`, scaffolded the npm-workspaces repository with the canonical scripts, and ported the five guard hooks and the steering files into `.kiro` (tasks 1.2 to 1.4). It built the winter tokens, the engine, and the first component library in dependency order, with tests first. Its sub-agents' work was dispatched and committed in steps, for example "test: add Storybook config, stories, play tests, and DOM snapshots for ui components".

Issues hit during this stretch, visible in the log:

- The supply-chain guard blocked `npm install -D jsdom` even though jsdom is on the approved list. Kiro tested the guard against sample payloads (jsdom, vitest, testing-library, and also `left-pad` and a fake scoped package) and fixed the guard script rather than bypassing it. It edited the guard again later when `@storybook/test-runner` was installed.
- The log shows no Kiro replies for the tasks run between 15:30 and 16:12.

_2026-12-26 16:12 to 16:16_

**Margaret asked/stated:** Status? ... I added credits. Please continue.

**Kiro response:** Resumed the task list and built the app layer (shared inputs panel, tool components, results display, branding assets, e2e responsive tests).

_2026-12-26 17:04_

**Margaret asked/stated:** What happened to App.tsx? Can you fix it? ... Continue where you were. ... I also need commands in package.json for running the token Storybook. ... I thought that was part of the original spec, having Storybook for the design library? ... OK, please just continue with the task list.

**Kiro response:** Repaired `app/src/App.tsx` (three replacements), then re-ran unit tests, type checking, e2e, ESLint, and Prettier. It confirmed the Storybook scripts and continued. It then committed a checkpoint covering tasks 1.2 to 4.9 and wired the husky pre-commit gate and the react review check (Req 16.4). It verified the gate by committing a scratch change that was meant to be blocked.

## Phase 3: The course correction (the component library she did not get to review)

_2026-12-26 17:18_

**Margaret asked/stated:** OK, I hate the design library. We should have stopped and iterated on that first.

1. The yeti: use this as the base instead, and iterate on it.
2. The Calculate button should just be a "button". The label can be anything, and it does need a border.
3. Masking: is there a way to mask the numbers (dollars and percents) as you type?
4. I despise the font. We need something sans-serif.
5. The dashed border on the input: no, never. That's hideous.
6. The month/year picker: you misunderstood. I want ONE picker, but you should be able to pick a month and year and/or enter mm/yyyy. The display should be MM/YYYY, numeric.
7. The chart: the Storybook examples look terrible (see image). All of these decisions need to be entered as spec changes and then redeveloped and tested.

**Kiro response:** This was the point where the process changed. The library had been built through task 4 without pausing for her review. Kiro began turning her seven points into spec changes.

_2026-12-26 17:19 and 17:21_

**Margaret asked/stated:** This is terrible, and we need more padding between the input and the error messages. ... The yeti file is in the `/public` folder. Redraw it as SVG and make updates. I would like to decide on a font, so give me some options. Yes, review after each component. Add this to the steering file too.

**Kiro response:** Added the review rule to `.kiro/steering/working-agreements.md`: every new visual component, design-token change, or change to how a component looks or behaves stops after its tests and Storybook stories, and the product owner approves it in Storybook before the next component or any app screen using it starts. Review became its own task in `tasks.md`, and Kiro does not mark a review task complete without her explicit approval in the conversation. It amended `requirements.md`, `design.md`, and `tasks.md` (new section 6, reworking the library one component at a time) and moved the yeti reference art into `ui` (task 6.1).

_2026-12-26 17:35_

**Margaret asked/stated:** Let's go with Fredoka and Inter, two complementary fonts to use in the app.

**Kiro response:** Recorded Fredoka for the title and headings and Inter for body text and figures (Req 3.11). It added the two `@fontsource-variable` packages to the approved package list first, then installed them in `tokens` and built the foundations stories (typography, spacing, breakpoints).

_2026-12-26 17:51 to 17:57_

**Margaret asked/stated:** Status? ... Why is there a border? ... Masking isn't happening as I type, and this should be an e2e test. ... Why does this still have both? We only need one, per the design. ... The chart's horizontal axis is on top of the scale, and the legend is not centered. ... The mascot has not been redone. My file is in the `/public` folder. ... I'm lost. If you haven't rebuilt Storybook, how can I see the changes? How do I approve the foundations? For the button, we only need ONE option. The label is always provided and required. The default is NOT "Calculate". It's a button that always needs a label.

**Kiro response:** Added tasks and requirement changes for each point, including an e2e masking test, a single-variant Button with a required label, and chart axis and legend fixes. It explained how to rebuild Storybook and approve the foundations.

_2026-12-26 18:00 to 19:10 (approvals)_

**Margaret asked/stated:** Yes, I approve foundations. ... Approved Button. ... Approved. (five more times)

**Kiro response:** Each component stopped for her review after its tests and stories were done. Kiro marked each review task complete only after her approval message, then moved to the next component. The approvals, in order:

- 18:00, foundations (fonts, spacing, breakpoints).
- 18:04, Button (replaced CalculateButton with a general Button: required label, one style, solid border, single focus ring).
- 18:10, error messages and input styling, task 6.6 (Req 3.12 to 3.14, 5.3, 6.3, 7.5): no dashed borders and more space between input and error.
- 18:19, live money and percent masking as you type, with a property test and an e2e test.
- 18:28, the single month/year picker (`monthYear.ts`, `MonthYearPicker`).
- 18:54, the yeti mascot, after the PNG switch below.
- 19:10, the payoff chart, rebuilt with chart data helpers, fixtures, tests, and Storybook snapshots.

_2026-12-26 18:41_

**Margaret asked/stated:** Um, this is what I see [screenshot]. If that's the best you can do with an SVG, then use the PNG. That is just a black blob.

**Kiro response:** Switched the yeti to her PNG as the base asset and regenerated the favicons from it, and updated the spec and tests. The earlier SVG redraw had been committed as "feat: redraw YetiMascot as full-figure SVG and regenerate favicons (Req 3.5, 12.2, 12.3)".

_2026-12-26 19:20_

**Margaret asked/stated:** Please make those two changes, but they must be made to the SPEC files first, not just to the code.

**Kiro response:** The two changes came from a Kiro suggestion that the log does not record. Kiro amended `requirements.md`, `design.md`, and `tasks.md` first, then wrote failing tests in `tokens`, `app`, and `e2e` before changing the code, including `ui/src/PayoffChart.tsx` and token values.

## Phase 4: Final review tweaks and PMI questions

_2026-12-26 19:51_

**Margaret asked/stated:** Number 3 [of her review list]. Everything looks good except one thing. The date picker is misleading. I think it should show the current month and year. And the text "payoff date" is strange, because that's not what this is. This is the START date for the new payment amount.

**Kiro response:** Amended the spec, then changed the picker default, the label and wording, the input state, persistence, and the engine input builder, with unit and e2e tests updated first.

_2026-12-26 19:57_

**Margaret asked/stated:** If I enter a value that is way too high for the escrow, it still runs. Can't we have a sanity check? I suppose you would need the original length of the loan to figure that out, so maybe not.

**Kiro response:** Replied with ideas for an escrow check (the log does not keep the reply text). She answered "No, don't do any of that," and Kiro made no change.

_2026-12-26 19:59_

**Margaret asked/stated:** Where are the Gherkin md test files? Did you write them, or build them from the acceptance criteria in the spec?

**Kiro response:** Answered the question (the log does not keep the reply text). She said "No, that's fine" (no Gherkin files were needed) and asked what was left.

_2026-12-26 20:06 to 20:12_

**Margaret asked/stated:** When PMI is removed, did you keep the PMI amount in the payment so it pays off faster? I'm trying to find an example. ... Oh, I see. By paying sooner you have fewer PMI payments, and that's what we show. OK, this is fine. ... What is the "PMI avoided" then? ... Yes.

**Kiro response:** Answered both questions (the log does not keep the reply text). Her own follow-up shows what she took from the first answer: paying sooner means fewer PMI payments. She said "Yes" to whatever Kiro proposed on the second, and the log does not show a code change at this point.

## Phase 5: Merge gate and Spec Conformance Check

_2026-12-26 20:17 and 20:18_

**Margaret asked/stated:** I don't know what you are asking. Why are we restoring the package-lock? ... Done.

**Kiro response:** Clarified the question. It built task 5.2, the pre-merge Spec Conformance Check: `scripts/spec-conformance.mjs` with an exemptions file, `.husky/pre-merge-commit` and `.husky/pre-push` hooks, and tests under `tokens/repo`. It proved the merge block on a scratch branch (`scratch/stale-req-proof`) containing a stale requirement reference, then ran unit, lint, format, and e2e suites. The commit was "feat: pre-merge Spec Conformance Check, hooks, and gap-closing tests (Req 16.5, 16.8)".

_2026-12-26 20:30 and 20:32_

**Margaret asked/stated:** Status? ... Why can't you commit the other files?

**Kiro response:** Committed the remaining task status and log files as "chore: record final task status and collaboration log (Req 16.5)".

## Phase 6: The react-code-review findings and section 7

_2026-12-26 20:34_

**Margaret asked/stated:** I ran a code review on this work and there are a handful of suggestions. In Kiro's preferred flow, how should these be handled? One by one, possibly modifying a spec or acceptance criteria if needed? ... Ignore the `.claude` folder in `.gitignore`, please.

**Kiro response:** Recommended handling each finding as a numbered task, amending the spec or acceptance criteria first where a finding changes behavior. It added `.claude/` to `.gitignore`.

_2026-12-26 20:35_

**Margaret asked/stated:** [Pasted the full output of the react-code-review skill, run in a separate Claude session outside Kiro: a quality score of 8/10, no critical issues, and warnings W1 to W7 and suggestions S1 to S7.] The findings included recreating chart dot components on every render (W1), help text that nothing points to via `aria-describedby` (W2), a single 668 kB JS chunk (W3), no error boundary (W4), and a possible bug where Clear does not empty unparseable drafts (W5).

**Kiro response:** Turned the findings into a new section 7 in `requirements.md`, `design.md`, and `tasks.md`.

_2026-12-26 20:38 and 20:39_

**Margaret asked/stated:** All as recommended. S7: yes, move the focus. ... Note in the COLLABORATION_LOG that this list came from the /react-code-review skill that I ran in an outside Claude session, please.

**Kiro response:** Amended the spec for the accepted findings and added the note about the outside review to the log.

_2026-12-26 20:41_

**Margaret asked/stated:** Also, I think we need some sort of visual code organization tree near the README, because the code base got large quickly. As for the above, 1) leave it.

**Kiro response:** Added a task for `CODEBASE.md`. It then worked through section 7 one finding at a time, each with a commit referencing requirements:

- "chore: tooling fixes from product owner's /react-code-review run (Req 16.4)".
- "fix: remount tool fields on Clear so unparseable drafts are emptied" (W5, Req 2.6).
- "fix: TabbedToolSwitcher aria-controls only on the selected tab" (W6, Req 2.4, 3.7).
- "refactor: extract useMaskedInput and MonthYearPopover" (W7a and S5, Req 5.1, 6.1, 7.1 to 7.4, 7.6).
- "fix: close Month/Year popover when keyboard focus leaves it" (W7b, Req 7.4).
- "fix: link help text to inputs via aria-describedby" (W2, Req 3.7, 2.9).
- "fix: move focus to the Calculate warning" (S7, Req 9.4).
- Lazy-loading the chart (W3), the app error boundary with an e2e test (W4), and a `TextInput` component.

_2026-12-26 20:56 and 20:57_

**Margaret asked/stated:** Do you have my original prompt for this feature? It was long and it wasn't recorded into the COLLABORATION_LOG, and I think it should be, at the beginning. ... Bummer. Leave it. Status. ... Resume.

**Kiro response:** Confirmed the original prompt was not recoverable and that only the backfilled summary exists. She decided to leave it. Kiro continued the task list.

## Phase 7: GitHub push and the pre-push gate

_2026-12-26 21:15 and 21:17_

**Margaret asked/stated:** I am trying to push the repo to GitHub, but it is failing on my project pre-push check (husky). Requirements 1.6 and 13.3 do not have a test linked. Can we exempt them or write a test? ... For 2, build the tests. And then finish the updates you were working on.

**Kiro response:** Wrote the tests for the two requirements rather than adding exemptions. It finished the remaining section 7 work, including `CODEBASE.md` (an annotated tree of the four workspaces, `scripts/`, and the `.kiro` folders) with a drift test, committed as "docs: add CODEBASE.md annotated tree with drift test (Req 13.3)". The log does not record the push itself.

## Phase 8: PMI is not reduced by early payoff (section 8)

_2026-12-27 12:32_

**Margaret asked/stated:** Approved. But I want to revisit the PMI issue. If I have a loan where I am not at 78% yet, and I pay it off sooner, wouldn't I reduce the PMI I would pay? I'm not seeing that and I'm confused.

**Kiro response:** Looked into how the engine handled PMI and made a proposal (the log does not keep the reply text). Her next prompt shows the gist: the PMI cancellation date did not move earlier with extra payments unless the borrower requested cancellation.

_2026-12-27 12:36_

**Margaret asked/stated:** OK, I think I like that proposal. I didn't realize the date was NOT accelerated by paying early unless you request it. That's what you are saying, correct? But there is a case where it says "PMI saved", and I'm baffled about what that number is calculating now, because it is not squaring with this revelation.

**Kiro response:** Replied with options for how the results should present PMI (the log does not keep the reply text). Her next prompt picks option A.

_2026-12-27 12:38_

**Margaret asked/stated:** I would do option A. Please update the spec and tests for this first. Are you done with the prior changes and tasks?

**Kiro response:** Amended `requirements.md`, `design.md`, and `tasks.md` first, then wrote failing engine tests (`pmiRequest.test.ts` and `property17-accelerated-pmi-request.test.ts`) before the implementation. The engine now computes an accelerated PMI request date and the PMI avoidable by requesting it ("feat: engine accelerated PMI request date and PMI avoidable by request", 12:42). The results display and e2e tests followed ("feat: results show accelerated PMI request date and avoidable PMI (Req 11.4, 11.5, 11.6)", 12:47). A conformance run with `--run-tests` followed.

_2026-12-27 13:18 and 13:34_

**Margaret asked/stated:** Approved. ... Approved.

**Kiro response:** After the first approval it did the remaining review cleanups S1, S2, S3, and S6 (a generic `TabbedToolSwitcher`, removal of the `meltdown-money-input` class use, and a shared `TextInput`; Req 2.3, 3.7). After the second it ran every suite (unit, type checking, Storybook build and test runner, e2e, lint, format, build) and committed "chore: checkpoint 7.16, all suites green and spec conformance clean (Req 16.4, 16.5, 16.8)".

## Phase 9: Focus on the first invalid field (section 9)

_2026-12-27 13:41 and 13:43_

**Margaret asked/stated:** 1 and 3 are good. The warning focus is NOT jumping me to the first input that has an error. Where is the focus taken? Can we remove the unnecessary exemption? ... Yes, go with the first invalid-field version. Update the spec and tests first.

**Kiro response:** Amended `requirements.md`, `design.md`, and `tasks.md`, then wrote failing unit and e2e tests. The Calculate flow now moves focus to the first invalid field (changes in `App.tsx`, the tool components, `SharedInputsPanel.tsx`, and `buildEngineInput.ts`), and the unneeded entry in `scripts/spec-conformance-exemptions.json` was removed.

_2026-12-27 13:53 and 13:54_

**Margaret asked/stated:** Approved. I don't think the interest is an issue. ... I deleted the branch.

**Kiro response:** Noted the approval. The log shows no further action from the branch deletion comment.

## Phase 10: Linting (section 10)

_2026-12-27 13:54 to 14:12_

**Margaret asked/stated:** We don't have linting? Are you sure? ... Yes, fix this gap. Make sure we note it in the collab log. Do not add jsx-a11y. ... Try again. I updated my plan. ... Approved.

**Kiro response:** Answered the linting question (the log does not keep the reply text). The work that followed shows the gap: there was no TypeScript or React Hooks linting. Kiro amended the spec, wrote a failing `tsLint.test.ts` first, and then set up `typescript-eslint` and `eslint-plugin-react-hooks` in `eslint.config.mjs`. It added a `typecheck` script and put it in the pre-commit gate right after lint, and amended `.kiro/steering/packages-and-scripts.md` first. `eslint-plugin-jsx-a11y` was not added, and the steering file records that the product owner declined it. It updated `README.md`, `CODEBASE.md`, and the collaboration log, and ran unit, e2e, type checking, lint, and format before she approved.

## Phase 11: npm audit, the yeti animation, and README edits

_2026-12-27 14:21 and 14:24_

**Margaret asked/stated:** What are the npm audit findings? I don't think that is super important right now. I am in the process of manually updating the README. ... I noted in the README: "`prefers-reduced-motion` | The yeti's idle animation is disabled for users who ask for reduced motion." But we don't have animation, do we?

**Kiro response:** Reported the audit findings, which she set aside, and checked the code for the animation question.

_2026-12-27 14:27 and 14:30_

**Margaret asked/stated:** Very subtle. OK, leave it. Are there any other places I need to update in the README? ... I fixed phase 2. Can you fix 1, 2, 3, 4, 5, 6? CI is next. I have instructions.

**Kiro response:** Listed the README sections that were out of date and edited `README.md` for items 1 to 6, then ran Prettier on it.

## Phase 12: Deploying to AWS (section 11)

_2026-12-27 14:38_

**Margaret asked/stated:** I've hooked up an AWS deploy user. So I can run `npm run build`, and if the output goes in `/dist`, I have two AWS commands for the deploy: an S3 sync of `./dist` to the `meltdown-app-mao` bucket with `--delete`, and a CloudFront invalidation of all paths, both with `--profile meltdown-deploy`. Should we bundle them all together? Is it safe to include in the git repo?

**Kiro response:** Advised bundling the commands into one script (the build output goes to `app/dist`). The bucket name, distribution ID, and profile name are identifiers rather than secrets, so they are safe to commit, and credentials stay in `~/.aws`.

_2026-12-27 14:40 and 14:41_

**Margaret asked/stated:** I want to deploy from my machine, not GitHub. ... The URL is https://da0fgxad3lue8.cloudfront.net.

**Kiro response:** Added Requirement 17 to `requirements.md` and `design.md` (build and deploy from the product owner's machine, never from CI, with no credentials in the repo) and added section 11 to `tasks.md`. It wrote a failing `tokens/repo/deploy.test.ts` first, then `scripts/deploy.sh`, a `deploy` script in `package.json`, amendments to `.kiro/steering/packages-and-scripts.md`, and updates to `README.md` and `CODEBASE.md`. The deploy script refuses to run unless on a clean `main` with lint, typecheck, and unit tests green, and supports a dry run. This was task 11.1 (commit c7a3be2).

Margaret set up the AWS deploy IAM user (profile `meltdown-deploy`) in a separate Claude session running in parallel with this work; Kiro never handled AWS credentials.

_2026-12-27 14:47_

**Margaret asked/stated:** Can we do option 2 and ignore those three files?

**Kiro response:** Changed the clean-tree guard in `scripts/deploy.sh` so it ignores the three tracking files that are rewritten by hooks and tools, with the spec, design, tasks, and test updated first. This was task 11.3 (commit 231c14b).

_2026-12-27 15:06_

**Margaret asked/stated:** Alright, it is deployed and working. Woo hoo! (Task 11.2, her own deploy, confirmed.)

**Kiro response:** Margaret ran the deploy herself (task 11.2). Kiro did not run it.

## Phase 13: This summary

_2026-12-27 15:06_

**Margaret asked/stated:** Now for some cleanup. We set up the hook to add to COLLABORATION_LOG, and honestly I should have thought it through more, because it is dense. I need a new file `*_SUMMARY_datetime.md`. I want to highlight the back and forth with Kiro in how this got built: the original statement (which we lost), and the back and forth, every time I asked a question, added a requirement, or gave feedback and iterated. That includes the issue where we didn't pause after the design library was built and had to backtrack, the react-code-review, and setting up the GitHub repo and deploying to AWS. Note that I set up the deploy user in an outside Claude session in parallel with this work. This is not spec'd work, just an outside request to produce the document. So much of the collaboration log is tool calls, which aren't useful in a summary of how I used Kiro to build this app spec first. Maybe format it as "Margaret asked/stated" and "Kiro response". Do not alter the existing log, and do not delete the file.

**Kiro response:** Wrote this file, reading `COLLABORATION_LOG.md` without modifying it.

## Patterns worth noting

- Every change went through the same order: `requirements.md`, then `design.md`, then `tasks.md`, then failing tests, then code. Changes she asked for directly in code terms were pushed back into the spec first (for example the 19:20 changes and the section 8 and 9 PMI and focus changes).
- After the component library was built without a pause, the working agreement was changed so each visual component stops for her approval in Storybook. Section 6 then ran one component at a time, with a short "approved" message after each.
- The safeguard hooks blocked or flagged some operations. The supply-chain guard blocked an approved package install, and Kiro fixed the guard and added the package to the approved list instead of bypassing it. Packages outside the approved list (such as jsx-a11y) were not installed.
- Kiro acted as an orchestrator, dispatching sub-agents for tasks and committing each task with a message that names its requirement numbers and the suites run.
- Outside work came into the repo through the same flow. The react-code-review results from a separate Claude session became section 7, and the deploy design came from her own AWS setup, with Requirement 17 written before any script.
