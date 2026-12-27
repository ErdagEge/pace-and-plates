import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTypescript,
  {
    ignores: [
      ".next/**",
      "next-env.d.ts",
      "test-results/**",
      "playwright-report/**",
      "src/data/remote/database.types.ts",
    ],
  },
  {
    // Business rules stay free of screens, storage and network calls.
    files: ["src/domain/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "react",
                "react-dom",
                "next",
                "next/*",
                "dexie",
                "dexie-react-hooks",
                "@supabase/*",
                "@/data/*",
                "@/features/*",
                "@/ui/*",
                "@/app/*",
              ],
              message: "src/domain is pure TypeScript. Pass what it needs as arguments.",
            },
          ],
        },
      ],
    },
  },
];

export default config;
