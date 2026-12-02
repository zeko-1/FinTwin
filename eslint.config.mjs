import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const engineFiles = "modules/cash-engine/**/*.{ts,tsx,js,jsx}";
const engineTests = [
  "modules/cash-engine/**/__tests__/**",
  "modules/cash-engine/**/*.{test,spec}.{ts,tsx,js,jsx}",
];

function engineImports(isTest = false) {
  const allowed = String.raw`\./|@/modules/(?:cash-engine|schemas)(?:/|$)`;
  const testImports = isTest ? "|vitest$|@/fixtures(?:/|$)" : "";

  return [
    "error",
    {
      patterns: [
        {
          regex: `^(?!(?:${allowed}${testImports})).+`,
          message:
            "The cash engine may only import its own files or schemas. Use the @/modules alias across directories.",
        },
        {
          regex: String.raw`(?:^|/)\.\.(?:/|$)`,
          message:
            "Use the @/modules alias instead of a parent-relative import in the cash engine.",
        },
      ],
    },
  ];
}

export default defineConfig([
  ...tseslint.configs.recommended,
  next.configs["core-web-vitals"],
  globalIgnores([".next/**", "out/**", "coverage/**", "next-env.d.ts"]),
  {
    files: [engineFiles],
    rules: {
      "no-restricted-imports": engineImports(),
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportExpression, CallExpression[callee.name='require']",
          message:
            "Use static imports in the cash engine so its dependencies can be checked.",
        },
      ],
    },
  },
  {
    files: engineTests,
    rules: { "no-restricted-imports": engineImports(true) },
  },
  {
    files: ["modules/{cash-lab,reports,twin,inputs}/**/*.{ts,tsx,js,jsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "(?:^|/)cash-engine(?:/|$)",
              message:
                "Use data or RunResult from the page-level container instead of importing the cash engine.",
            },
          ],
        },
      ],
    },
  },
]);
