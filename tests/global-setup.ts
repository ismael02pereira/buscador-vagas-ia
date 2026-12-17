import { execFileSync } from "node:child_process";

/** Os testes apagam dados, então só rodam em um banco separado e explícito. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Defina TEST_DATABASE_URL com um banco exclusivo para testes.");

  process.env.DATABASE_URL = url;
  execFileSync("npx", ["prisma", "migrate", "deploy"], { stdio: "pipe", env: process.env });
}
