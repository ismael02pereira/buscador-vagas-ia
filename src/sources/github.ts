import { z } from "zod";
import { getJson } from "./http.js";
import type { CollectedJob, JobSource } from "./types.js";

const PAGE_SIZE = 100;
const MAX_PAGES = 3;

const issuesSchema = z.array(
  z.object({
    number: z.number(),
    title: z.string(),
    html_url: z.string(),
    body: z.string().nullable(),
    created_at: z.coerce.date(),
    labels: z.array(z.object({ name: z.string() })),
    pull_request: z.unknown().optional(),
  }),
);

/** Títulos costumam ser "[Remoto] Dev PHP na Empresa X" ou "Dev PHP @ Empresa X". */
export function companyFromTitle(title: string): string | null {
  return title.match(/(?:\sn[ao]\s|@|\sat\s)\s*([^[\]\-|()@]+)$/i)?.[1]?.trim() ?? null;
}

/** Comunidades brasileiras publicam vagas como issues, por exemplo em backend-br/vagas. */
export function githubSource(repo: string, token?: string): JobSource {
  return {
    name: `GitHub ${repo}`,
    async fetchJobs(since) {
      const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
      const jobs: CollectedJob[] = [];

      for (let page = 1; page <= MAX_PAGES; page++) {
        const url = `https://api.github.com/repos/${repo}/issues?state=open&per_page=${PAGE_SIZE}&page=${page}`;
        const issues = await getJson(url, issuesSchema, headers);

        for (const issue of issues) {
          // A API devolve pull requests junto com as issues.
          if (issue.pull_request || issue.created_at < since) continue;
          jobs.push({
            externalId: `github:${repo}:${issue.number}`,
            source: `GitHub ${repo}`,
            title: issue.title,
            company: companyFromTitle(issue.title),
            location: issue.labels.map((label) => label.name).join(", ") || null,
            url: issue.html_url,
            description: issue.body ?? "",
            publishedAt: issue.created_at,
          });
        }

        // As issues vêm da mais nova para a mais antiga.
        const oldest = issues.at(-1);
        if (issues.length < PAGE_SIZE || (oldest && oldest.created_at < since)) break;
      }

      return jobs;
    },
  };
}
