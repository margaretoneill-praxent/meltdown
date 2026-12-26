/**
 * Root ESLint configuration (Requirement 3.4 gate; canonical `lint` script
 * runs `eslint .`).
 *
 * TOKEN-LITERAL RULE (Requirements 3.3, 3.4)
 * -----------------------------------------
 * The only files allowed to contain raw design-token literals are
 * `tokens/winter.css` (the CSS custom-property library) and
 * `tokens/src/index.ts` (its typed mirror consumed by tests). Everywhere else,
 * hard-coded values are rejected by two cooperating mechanisms:
 *
 * 1. CSS files (outside tokens/winter.css) are linted by the local
 *    `meltdown/no-css-hardcoded-tokens` rule below. ESLint cannot parse CSS,
 *    so the `meltdown/css` processor wraps each stylesheet's text in a single
 *    JS string literal inside a virtual file named
 *    `0_meltdown-css-virtual.js`, and a config block matching that virtual
 *    filename (with its leading block index) enables the rule against it. The rule scans the stylesheet text
 *    for:
 *      - hex color literals (3, 4, 6, or 8 hex digits after the hash)
 *      - CSS rgb-family color functions
 *      - spacing declarations (padding/margin/gap/inset/offsets) whose value
 *        contains a px literal without a var() reference
 *      - @media/@container conditions carrying a hard-coded px width
 *    Violations must be fixed by referencing the winter custom properties
 *    from tokens/winter.css or by using its layout scaffolding classes.
 *    The virtual block emitted for `tokens/winter.css` itself is excluded so
 *    the sanctioned token literals are never reported.
 *
 * 2. JS sources are covered by `no-restricted-syntax` selectors banning hex
 *    color literals and inline style props that hard-code px sizes.
 *    TypeScript and TSX parsing requires the typescript-eslint parser, which
 *    is not yet on the approved package list; until the steering file is
 *    amended, the same patterns for .ts/.tsx/.jsx files are enforced by
 *    scripts/lint-token-literals.sh, which the pre-commit gate (task 5.1)
 *    runs alongside ESLint and Prettier.
 */
const meltdownPlugin = {
  rules: {
    "no-css-hardcoded-tokens": {
      meta: {
        type: "problem",
        docs: {
          description:
            "Reject hard-coded color, padding, spacing, and breakpoint literals in CSS outside tokens/winter.css (Requirements 3.3, 3.4).",
        },
        schema: [],
      },
      create(context) {
        const bannedProperties =
          /^(?:padding(?:-[a-z]+)?|margin(?:-[a-z]+)?|gap|row-gap|column-gap|inset|top|right|bottom|left|offset(?:-[a-z]+)?)$/;
        return {
          Literal(node) {
            if (typeof node.value !== "string" || !node.value.includes(":")) {
              return;
            }
            const css = node.value;
            const report = (snippet, reason) => {
              context.report({
                node,
                message:
                  '{{reason}} Raw literal "{{snippet}}" - reference a --meltdown-* custom property from tokens/winter.css instead (Requirement 3.4).',
                data: { reason, snippet },
              });
            };
            for (const match of css.matchAll(
              /#[0-9a-fA-F]{3,4}(?:[0-9a-fA-F]{2})?(?:[0-9a-fA-F]{2})?\b/g,
            )) {
              report(match[0], "Hard-coded color literal.");
            }
            for (const match of css.matchAll(/\brgba?\(/g)) {
              report(match[0], "Hard-coded color function.");
            }
            for (const match of css.matchAll(/([a-z-]+)\s*:\s*([^;}]+);/g)) {
              const [, property, value] = match;
              if (
                bannedProperties.test(property) &&
                /\d+px/.test(value) &&
                !value.includes("var(")
              ) {
                report(`${property}: ${value}`, "Hard-coded spacing literal.");
              }
            }
            for (const match of css.matchAll(/@(?:media|container)\b[^{]*/g)) {
              if (/\d+px/.test(match[0])) {
                report(
                  match[0].trim(),
                  "Hard-coded media/container query width.",
                );
              }
            }
          },
        };
      },
    },
  },
  processors: {
    css: {
      preprocess(text) {
        return [
          {
            filename: "meltdown-css-virtual.js",
            text: `const css = ${JSON.stringify(text)};\n`,
          },
        ];
      },
      postprocess(messages) {
        return messages.flat();
      },
    },
  },
};

export default [
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "build/**",
      "coverage/**",
      "storybook-static/**",
      "**/storybook-static/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  {
    files: ["**/*.js", "**/*.mjs", "**/*.cjs"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/^#[0-9a-fA-F]{3,8}$/]",
          message:
            "Hard-coded color literal: use winter.css custom properties (Requirement 3.4).",
        },
        {
          selector:
            "JSXAttribute[name.name='style'] JSXExpressionContainer ObjectExpression Property > Literal[value=/\\d+px/]",
          message:
            "Hard-coded px size in an inline style: use winter.css custom properties (Requirement 3.4).",
        },
      ],
    },
  },
  // Attach the CSS text processor to every stylesheet except the sanctioned
  // tokens library itself.
  {
    files: ["**/*.css"],
    ignores: ["tokens/winter.css"],
    plugins: { meltdown: meltdownPlugin },
    processor: "meltdown/css",
  },
  // Enable the token-literal rule on the virtual JS block the processor
  // emits for each stylesheet. The block for tokens/winter.css is excluded so
  // the token library's own literals stay legal.
  {
    files: ["**/*meltdown-css-virtual.js"],
    ignores: ["**/winter.css/**"],
    plugins: { meltdown: meltdownPlugin },
    rules: {
      "meltdown/no-css-hardcoded-tokens": "error",
    },
  },
];
