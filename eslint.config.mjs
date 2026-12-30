import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: [
      ".next/**",
      ".next-prod/**",
      ".next-preview/**",
      ".test-runs/**",
      "node_modules/**",
      "coverage/**",
      "playwright-report/**",
      "test-results/**",
      "design/**",
      "design-system/**",
      "prototype-reference/**",
      "specs/**",
      "tests/fixtures/**",
      "next-env.d.ts",
    ],
  },
];
export default config;
