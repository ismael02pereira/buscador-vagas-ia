import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  // Vazio durante o `prisma generate`, que não acessa o banco.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
