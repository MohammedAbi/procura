import { z } from "zod";
import { hash } from "@node-rs/argon2";
export function hashPassword(value: string) {
  return hash(value, { memoryCost: 19456, timeCost: 3, parallelism: 1 });
}

export const newPassword = z
  .string()
  .min(16)
  .max(256)
  .refine((value) => value.trim().length >= 16);
