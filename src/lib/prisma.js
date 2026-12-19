import pkg from "@prisma/client";

const { PrismaClient } = pkg;
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__sedapPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__sedapPrisma = prisma;
}
