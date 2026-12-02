import next from "@next/eslint-plugin-next";
import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const engineFiles = "modules/cash-engine/**/*.{ts,tsx,js,jsx}";
const engineTests = [
  "modules/cash-engine/**/__tests__/**",
  "modules/cash-engine/**/*.{test,spec}.{ts,tsx,js,jsx}",
];
const supabaseImport = {
  regex: "^@supabase/(?:supabase-js|ssr)(?:/|$)",
  message: "Use Supabase clients only in modules/storage and modules/auth.",
};
const supabaseSelector = supabaseImport.regex.replaceAll(
  "/",
  String.raw`\u002F`,
);
const supabaseSyntax = {
  selector: [
    `ImportExpression[source.value=/${supabaseSelector}/]`,
    `ImportExpression[source.quasis.0.value.cooked=/${supabaseSelector}/]`,
    `TSImportType[source.value=/${supabaseSelector}/]`,
    `TSExternalModuleReference[expression.value=/${supabaseSelector}/]`,
    `CallExpression[callee.name='require'][arguments.0.value=/${supabaseSelector}/]`,
    `CallExpression[callee.name='require'][arguments.0.quasis.0.value.cooked=/${supabaseSelector}/]`,
  ].join(", "),
  message: supabaseImport.message,
};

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
    files: ["**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"],
    ignores: ["modules/storage/**", "modules/auth/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [supabaseImport] }],
      "no-restricted-syntax": ["error", supabaseSyntax],
    },
  },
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
        supabaseSyntax,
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
            supabaseImport,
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
