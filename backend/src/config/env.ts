import { z } from "zod";

const config = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]),
    SLOW_API_MS: z.coerce.number().int().positive().default(500),
    PORT: z.coerce.number().int().min(1).max(65535).default(3001),
    DATABASE_URL: z
      .url({ protocol: /^mysql$/ })
      .refine(
        (url) =>
          URL.canParse(url) &&
          !!new URL(url).password &&
          new URL(url).pathname.length > 1,
      ),
    FRONTEND_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .refine(
        (value) => URL.canParse(value) && new URL(value).origin === value,
      ),
    SESSION_SECRET: z.string().min(32),
  })
  .refine(
    (c) =>
      c.NODE_ENV !== "production" || c.FRONTEND_ORIGIN.startsWith("https://"),
  );
export type Config = z.infer<typeof config>;
export function readConfig(env: NodeJS.ProcessEnv): Config {
  const result = config.safeParse(env);
  if (!result.success)
    throw new Error(
      "Invalid server configuration. Check the backend environment settings.",
    );
  return result.data;
}
