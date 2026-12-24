import js from "@eslint/js";
import ts from "typescript-eslint";
import { defineConfig } from "eslint/config";
export default defineConfig(
  { ignores: ["dist/**", "src/generated/**", "coverage/**", ".local/**"] },
  js.configs.recommended,
  { files: ["**/*.ts"], extends: [ts.configs.recommended] },
);
