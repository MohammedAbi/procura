import { hash } from "@node-rs/argon2";
export function hashPassword(value: string) {
  return hash(value, { memoryCost: 19456, timeCost: 3, parallelism: 1 });
}
