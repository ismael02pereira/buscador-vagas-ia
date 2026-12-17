import { readFile } from "node:fs/promises";
import cron from "node-cron";
import { claudeAssistant } from "./ai.js";
import { createApp } from "./app.js";
import { collectJobs } from "./collector.js";
import { loadConfig } from "./config.js";
import { createPrisma } from "./prisma.js";
import { searchProfile } from "./search-profile.js";
import { githubSource } from "./sources/github.js";
import { remotiveSource } from "./sources/remotive.js";

const config = loadConfig();
const prisma = createPrisma(config.DATABASE_URL);

const sources = [
  ...searchProfile.githubRepos.map((repo) => githubSource(repo, config.GITHUB_TOKEN)),
  ...searchProfile.remotiveTerms.map(remotiveSource),
];

async function collect() {
  const result = await collectJobs(prisma, sources, searchProfile);
  console.log("[busca]", JSON.stringify(result));
  return result;
}

async function loadResume() {
  try {
    return (await readFile(config.RESUME_PATH, "utf8")).trim() || null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

const app = createApp({
  prisma,
  apiToken: config.API_TOKEN,
  collect,
  loadResume,
  assistant: config.ANTHROPIC_API_KEY
    ? claudeAssistant({ apiKey: config.ANTHROPIC_API_KEY, model: config.ANTHROPIC_MODEL })
    : undefined,
});

cron.schedule(
  config.COLLECT_CRON,
  () => collect().catch((error) => console.error("[busca] falhou:", error)),
  { timezone: "America/Sao_Paulo" },
);

const server = app.listen(config.PORT, () => console.log(`http://localhost:${config.PORT}`));

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => prisma.$disconnect().then(() => process.exit(0)));
  });
}
