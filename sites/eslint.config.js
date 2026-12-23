//  @ts-check

import { tanstackConfig } from "@tanstack/eslint-config"

export default [
  ...tanstackConfig,
  {
    rules: {
      "import/no-cycle": "off",
      "import/order": "off",
      "import/consistent-type-specifier-style": "off",
      "sort-imports": "off",
      "@typescript-eslint/array-type": "off",
      "@typescript-eslint/require-await": "off",
      "pnpm/json-enforce-catalog": "off",
    },
  },
  {
    files: ["main/**", "shared/**"],
    rules: {
      "@typescript-eslint/consistent-type-definitions": ["error", "interface"],
      "no-nested-ternary": "error",
    },
  },
  {
    ignores: [
      "eslint.config.js",
      "**/dist/**",
      "**/src/shared/ui/shadcn/**",
      "**/src/routeTree.gen.ts",
      "shared/data/**",
      "shared/shots/**",
    ],
  },
]
