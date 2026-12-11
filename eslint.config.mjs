import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import jsxA11y from "eslint-plugin-jsx-a11y";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Accessibility (PRD WCAG 2.1 AA target): the full recommended jsx-a11y rule set, on top of Next's defaults.
  { files: ["src/**/*.tsx"], rules: { ...jsxA11y.flatConfigs.recommended.rules, "jsx-a11y/aria-role": ["error", { ignoreNonDOM: true }], "jsx-a11y/label-has-associated-control": ["error", { controlComponents: ["PasswordInput"], depth: 3 }] } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "backend/**",
    "api/_bundle.cjs",
    "video/**",
  ]),
]);

export default eslintConfig;
