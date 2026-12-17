import type { PrismaClient } from "./generated/prisma/client.js";
import { type SearchProfile, scoreJob } from "./scoring.js";
import type { JobSource } from "./sources/types.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface CollectResult {
  found: number;
  created: number;
  failures: { source: string; message: string }[];
}

/**
 * Busca em todas as fontes e grava só as vagas novas. Uma fonte fora do ar não
 * impede as outras, mas a falha volta no resultado em vez de ficar escondida.
 */
export async function collectJobs(
  prisma: PrismaClient,
  sources: JobSource[],
  profile: SearchProfile,
  now = new Date(),
): Promise<CollectResult> {
  const since = new Date(now.getTime() - profile.maxAgeDays * DAY_MS);
  const results = await Promise.allSettled(sources.map((source) => source.fetchJobs(since)));
  const failures: CollectResult["failures"] = [];

  const jobs = results.flatMap((result, index) => {
    if (result.status === "fulfilled") return result.value;
    const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
    failures.push({ source: sources[index]?.name ?? "desconhecida", message });
    return [];
  });

  // Termos diferentes trazem a mesma vaga; o índice único cuida das buscas anteriores.
  const unique = [...new Map(jobs.map((job) => [job.externalId, job])).values()];

  const { count } = await prisma.job.createMany({
    data: unique.map((job) => {
      const { score, keywords } = scoreJob(job, profile);
      return { ...job, keywords, score, keywordScore: score };
    }),
    skipDuplicates: true,
  });

  return { found: unique.length, created: count, failures };
}
