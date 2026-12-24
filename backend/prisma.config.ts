import { config } from "dotenv";
import { defineConfig } from "prisma/config";

const testing = process.env.NODE_ENV === "test";
config({ path: testing ? ".env.test" : ".env", quiet: true });
const url = process.env.MIGRATION_DATABASE_URL ?? process.env.DATABASE_URL;
if (testing && url) {
  const target = new URL(url);
  if (
    target.pathname !== "/procura_test" ||
    !["127.0.0.1", "localhost"].includes(target.hostname)
  )
    throw new Error(
      "Test migrations require a separate local procura_test schema.",
    );
}
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url },
});
