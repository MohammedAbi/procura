import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../generated/prisma/client.js";

export function database(url: string) {
  return new PrismaClient({ adapter: new PrismaMariaDb(url) });
}
export type Database = ReturnType<typeof database>;
