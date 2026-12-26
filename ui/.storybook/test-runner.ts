import type { TestRunnerConfig } from "@storybook/test-runner";

/**
 * Visual snapshots without an image-diff package: after each story renders and
 * its play function finishes, the rendered DOM is compared to a stored snapshot
 * (Req 4.4, 16.8).
 */
const config: TestRunnerConfig = {
  async postVisit(page) {
    const html = await page.locator("#storybook-root").innerHTML();
    expect(html).toMatchSnapshot();
  },
};

export default config;
