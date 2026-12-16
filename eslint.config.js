import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default defineConfig(
  globalIgnores(["dist", "src-tauri", ".remember"]),
  js.configs.recommended,
  tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    // Domain logic stays framework-free so it can be tested on its own.
    files: ["src/domain/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["react", "react-dom", "react/*", "@tauri-apps/*"],
              message: "src/domain must not depend on React or Tauri.",
            },
            {
              group: [
                "**/app/**",
                "**/features/**",
                "**/components/**",
                "**/i18n/**",
                "**/lib/**",
              ],
              message: "src/domain must not import UI or infrastructure code.",
            },
          ],
        },
      ],
    },
  },
);
