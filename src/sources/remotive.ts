import { z } from "zod";
import { getJson, htmlToText } from "./http.js";
import type { JobSource } from "./types.js";

const responseSchema = z.object({
  jobs: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      company_name: z.string(),
      candidate_required_location: z.string(),
      url: z.string(),
      description: z.string(),
      publication_date: z.coerce.date(),
    }),
  ),
});

/** Vagas remotas internacionais, geralmente em inglês. */
export function remotiveSource(term: string): JobSource {
  return {
    name: `Remotive "${term}"`,
    async fetchJobs(since) {
      const url = `https://remotive.com/api/remote-jobs?search=${encodeURIComponent(term)}&limit=50`;
      const { jobs } = await getJson(url, responseSchema);

      return jobs
        .filter((job) => job.publication_date >= since)
        .map((job) => ({
          externalId: `remotive:${job.id}`,
          source: "Remotive",
          title: job.title,
          company: job.company_name,
          location: `Remoto, ${job.candidate_required_location || "global"}`,
          url: job.url,
          description: htmlToText(job.description),
          publishedAt: job.publication_date,
        }));
    },
  };
}
