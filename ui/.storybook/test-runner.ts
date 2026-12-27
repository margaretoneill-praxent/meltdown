import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Page } from "playwright";
import { getStoryContext, type TestRunnerConfig } from "@storybook/test-runner";

/**
 * axe-core ships as a dependency of `@storybook/addon-a11y`, the engine behind
 * Storybook's Accessibility panel. It is injected into the story page and run
 * the way the panel runs it (whole body, `region` rule off, the story's own
 * `parameters.a11y.config`), so the test runner reports what the panel shows
 * (Req 3.7, 3.15).
 */
const requireFromUi = createRequire(`${process.cwd()}/package.json`);
const axeSource = readFileSync(
  requireFromUi.resolve("axe-core/axe.min.js"),
  "utf8",
);

/** Stories whose accessibility is gated automatically. */
const A11Y_GATED_STORY = /^components-payoffchart--/;

interface AxeRule {
  id: string;
  [key: string]: unknown;
}

interface AxeFinding {
  id: string;
  help: string;
  nodes: { target: unknown[]; html: string }[];
}

interface AxeReport {
  violations: AxeFinding[];
  incomplete: AxeFinding[];
}

async function runAxe(page: Page, rules: AxeRule[]): Promise<AxeReport> {
  await page.evaluate(axeSource);
  return page.evaluate(async (configuredRules) => {
    type Raw = {
      id: string;
      help: string;
      nodes: { target: unknown[]; html: string }[];
    };
    const axe = (
      window as unknown as {
        axe: {
          configure: (config: unknown) => void;
          run: (
            context: Element,
          ) => Promise<{ violations: Raw[]; incomplete: Raw[] }>;
        };
      }
    ).axe;
    axe.configure({
      rules: [{ id: "region", enabled: false }, ...configuredRules],
    });
    const results = await axe.run(document.body);
    const slim = (list: Raw[]) =>
      list.map((v) => ({
        id: v.id,
        help: v.help,
        nodes: v.nodes.map((n) => ({
          target: n.target,
          html: n.html.slice(0, 200),
        })),
      }));
    return {
      violations: slim(results.violations),
      incomplete: slim(results.incomplete),
    };
  }, rules);
}

/**
 * Visual snapshots without an image-diff package: after each story renders and
 * its play function finishes, the rendered DOM is compared to a stored snapshot
 * (Req 4.4, 16.8). Gated stories must also report zero axe violations and zero
 * inconclusive ("needs review") results, matching a clean Accessibility panel.
 */
const config: TestRunnerConfig = {
  async postVisit(page, context) {
    const html = await page.locator("#storybook-root").innerHTML();
    expect(html).toMatchSnapshot();
    if (A11Y_GATED_STORY.test(context.id)) {
      const storyContext = await getStoryContext(page, context);
      const rules = (storyContext.parameters?.a11y?.config?.rules ??
        []) as AxeRule[];
      const report = await runAxe(page, rules);
      expect(report).toEqual({ violations: [], incomplete: [] });
    }
  },
};
export default config;
