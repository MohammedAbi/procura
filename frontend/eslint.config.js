import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import globals from "globals";
import hooks from "eslint-plugin-react-hooks";
import refresh from "eslint-plugin-react-refresh";
import ts from "typescript-eslint";
export default defineConfig(
  { ignores: ["dist/**"] },
  js.configs.recommended,
  { files: ["**/*.{ts,tsx}"], extends: [ts.configs.recommended] },
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    extends: [hooks.configs.flat.recommended, refresh.configs.vite],
  },
);
