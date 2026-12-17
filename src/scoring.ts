export interface SearchProfile {
  maxAgeDays: number;
  githubRepos: string[];
  remotiveTerms: string[];
  keywords: Record<string, number>;
  titleBonus: Record<string, number>;
  titlePenalties: Record<string, number>;
}

/**
 * Procura o termo como palavra inteira. Com um simples `includes`, "api"
 * apareceria em "capital" e "java" em "javascript".
 */
export function containsTerm(text: string, term: string): boolean {
  const isPrefix = term.endsWith("*");
  const word = (isPrefix ? term.slice(0, -1) : term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const end = isPrefix ? "" : "(?![\\p{L}\\p{N}])";
  return new RegExp(`(?<![\\p{L}\\p{N}])${word}${end}`, "iu").test(text);
}

/** Nota de 0 a 100 por palavras-chave: rápida, gratuita e suficiente para ordenar a lista. */
export function scoreJob(
  job: { title: string; location: string | null; description: string },
  profile: Pick<SearchProfile, "keywords" | "titleBonus" | "titlePenalties">,
): { score: number; keywords: string[] } {
  const text = [job.title, job.location, job.description].join("\n");
  const found = Object.entries(profile.keywords).filter(([term]) => containsTerm(text, term));

  const sumInTitle = (weights: Record<string, number>) =>
    Object.entries(weights)
      .filter(([term]) => containsTerm(job.title, term))
      .reduce((total, [, weight]) => total + weight, 0);

  const total =
    found.reduce((sum, [, weight]) => sum + weight, 0) +
    sumInTitle(profile.titleBonus) -
    sumInTitle(profile.titlePenalties);

  return {
    score: Math.max(0, Math.min(100, total)),
    keywords: found.map(([term]) => term.replace("*", "")),
  };
}
