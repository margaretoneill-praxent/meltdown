# Working Agreements

These agreements govern how every change to the Meltdown repository is made, by humans and AI assistants alike. They are process rules, not product behavior; the testable system behavior lives in `.kiro/specs/*/requirements.md`. Working agreements are in context for every coding turn, and the mechanical gates that enforce them (pre-commit gate, Spec Conformance Check, Repository Safeguards) are defined in `.kiro/steering/packages-and-scripts.md` and `.kiro/steering/safeguards-policy.md`, with the React code review checklist the pre-commit gate applies defined in `.kiro/steering/react-code-review.md`.

## Spec-first change flow

1. **Spec before code.** No production code is written until a requirement for that behavior exists in the active spec's `requirements.md`. If a change has no requirement covering it, author the requirement first (see "Adding or changing requirements" below).
2. **Design before structure.** Every package boundary, module, component, interface, and data model is classified in `design.md` before it is implemented. In particular, any new UI element is classified as a Component Library component or an app-only component in `design.md` before it is built (Requirement 4.5).
3. **Tasks before work.** Implementation work is only picked up from the active spec's `tasks.md`, one task at a time, in dependency order. The build order locked in `design.md` is binding: tokens and engine (with green tests) before the Component Library, and the Component Library (with green tests and stories) before the app screens that consume it (Requirements 4.1, 4.6).
4. **Product-owner review of every visual component.** Any new visual component, design-token change, or change to how a component looks or behaves stops once its tests and Storybook stories are done. The product owner reviews it in Storybook (`npm run storybook`) and either approves it or asks for changes. Work on the next component, and any app screen that uses the component, does not start until the product owner approves. Each review is its own task in `tasks.md`, and the AI assistant never marks a review task complete without the product owner's explicit approval in the conversation. Change requests from a review go through the spec-first change flow below before the component is reworked.
5. **Trace every change.** Each change should be relatable to a requirement number or to repository tooling. When a task's `_Requirements:_` annotation exists, the tests and code produced for it carry those requirement IDs (see "Requirement traceability" below).

## Tests written before implementing code

- For any new behavior, the failing or skeleton test is written **before** the implementation, and the implementation is grown until the test passes. Engine functions get unit tests plus their designated property tests; shared components get Vitest + React Testing Library tests plus Storybook stories demonstrating formatting, masking, error states, and required-field denotation (Requirements 16.8).
- Property-based tests use fast-check with at least 100 iterations per property and annotate the properties they validate (`**Validates: Requirements 8.3**` style) as specified in the design document's Correctness Properties section.
- Tests validate real functionality: no mocks or fakes whose purpose is to make a failing test pass.
- A task is not complete until its tests pass in the canonical suites (`test:unit`, Storybook test runner where applicable, `test:e2e` for app behavior) and lint/format checks are clean.

## Commit messages

- Every commit message must be **under 2000 characters**.
- The subject line uses a conventional prefix (`feat:`, `fix:`, `test:`, `chore:`, `docs:`, `refactor:`) and a concise summary.
- When the commit implements, tests, or otherwise traces to spec behavior, the message body **references the requirement numbers** it satisfies, e.g. `(Req 8.3, 8.18)` or `Requirements 5.1–5.5`. Pure tooling commits may reference the tooling requirement (16.x) or state explicitly that no requirement applies.
- The body states what changed and why, names the suites run, and does not paste raw transcripts.

## Adding or changing requirements

New behavior enters the repository in this order, and no step is skipped:

1. **requirements.md** — add or amend the acceptance criteria (user story format, `THE/WHEN/SHALL` wording), keeping every criterion independently testable and free of process content.
2. **design.md** — update the architecture, components/interfaces, data models, error handling, testing strategy, and correctness properties affected by the change; classify any new UI element as library or app-only.
3. **tasks.md** — add or amend tasks with `_Requirements:_` annotations and update the dependency graph waves.
4. Only then write tests and code for the change, following the tests-first rule above.

Changing an existing acceptance criterion is treated the same way: amend the spec first, then design, then tasks, then code. Criteria are never silently reinterpreted in code.

## Requirement traceability

- Unit and property test names include the requirement IDs they validate (e.g. `describe("monthly interest rounds half-up (Req 8.3)")`), so the pre-merge Spec Conformance Check can cross-reference implemented requirements against tests.
- The commit gate runs the React code review checklist defined in `.kiro/steering/react-code-review.md`, linting, the unit suite, and the end-to-end browser suite before a commit may land (Requirement 16.4); the merge gate runs the Spec Conformance Check toward `main` (Requirement 16.5).

## Session hygiene

- The collaboration log (`COLLABORATION_LOG.md`) is maintained by hooks; do not hand-edit it except to true up backfilled history.
- Never introduce personally identifiable information into inputs, code, tests, or persisted payloads (Requirements 14.1–14.3); the Repository Safeguards PII scan backs this up mechanically.
- Do not add npm dependencies outside the approved package list; update `.kiro/steering/packages-and-scripts.md` first (see that file for the list and the amendment rule).
