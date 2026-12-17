import { createHash, timingSafeEqual } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import type { JobAssistant } from "./ai.js";
import type { CollectResult } from "./collector.js";
import { HttpError } from "./errors.js";
import { JobStatus, type Prisma, type PrismaClient } from "./generated/prisma/client.js";

export interface AppDependencies {
  prisma: PrismaClient;
  apiToken: string;
  collect: () => Promise<CollectResult>;
  /** Ausente quando não há chave da Anthropic: a busca e a nota continuam funcionando. */
  assistant?: JobAssistant;
  loadResume: () => Promise<string | null>;
}

const listQuery = z.object({
  status: z.enum(JobStatus).optional(),
  minScore: z.coerce.number().int().min(0).max(100).default(0),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

const idParams = z.object({ id: z.uuid() });
const statusBody = z.object({ status: z.enum(JobStatus) });
const PAGE_SIZE = 50;

const digest = (value: string) => createHash("sha256").update(value).digest();

export function createApp({ prisma, apiToken, collect, assistant, loadResume }: AppDependencies) {
  const app = express();
  const api = express.Router();
  const expectedToken = digest(`Bearer ${apiToken}`);
  let collecting = false;

  app.disable("x-powered-by");
  app.use(express.static("public"));
  app.use(express.json());
  app.use("/api", api);

  api.use((req, _res, next) => {
    const received = digest(req.headers.authorization ?? "");
    next(timingSafeEqual(received, expectedToken) ? undefined : new HttpError(401, "Token inválido."));
  });

  async function findJob(req: Request) {
    const { id } = idParams.parse(req.params);
    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) throw new HttpError(404, "Vaga não encontrada.");
    return job;
  }

  async function requireAi() {
    if (!assistant) throw new HttpError(503, "Configure ANTHROPIC_API_KEY para usar a IA.");
    const resume = await loadResume();
    if (!resume) throw new HttpError(409, "Crie o arquivo do currículo antes de usar a IA.");
    return { assistant, resume };
  }

  api.get("/jobs", async (req, res) => {
    const { status, minScore, q, page } = listQuery.parse(req.query);
    const where: Prisma.JobWhereInput = { status, score: { gte: minScore } };
    if (q) {
      const contains = { contains: q, mode: "insensitive" as const };
      where.OR = [{ title: contains }, { company: contains }, { description: contains }];
    }

    const [total, jobs] = await Promise.all([
      prisma.job.count({ where }),
      prisma.job.findMany({
        where,
        omit: { description: true, draftSubject: true, draftBody: true },
        orderBy: [{ score: "desc" }, { publishedAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
    ]);
    res.json({ total, page, pageSize: PAGE_SIZE, jobs });
  });

  api.post("/jobs/collect", async (_req, res) => {
    if (collecting) throw new HttpError(409, "Já existe uma busca em andamento.");
    collecting = true;
    try {
      res.json(await collect());
    } finally {
      collecting = false;
    }
  });

  api.get("/jobs/:id", async (req, res) => {
    res.json(await findJob(req));
  });

  api.patch("/jobs/:id", async (req, res) => {
    const { status } = statusBody.parse(req.body);
    const { id } = await findJob(req);
    res.json(await prisma.job.update({ where: { id }, data: { status } }));
  });

  api.post("/jobs/:id/analysis", async (req, res) => {
    const job = await findJob(req);
    const ai = await requireAi();
    const analysis = await ai.assistant.analyze(job, ai.resume);
    res.json(await prisma.job.update({ where: { id: job.id }, data: { analysis, score: analysis.score } }));
  });

  api.post("/jobs/:id/draft", async (req, res) => {
    const job = await findJob(req);
    const ai = await requireAi();
    const draft = await ai.assistant.draftMessage(job, ai.resume);
    res.json(
      await prisma.job.update({
        where: { id: job.id },
        data: { draftSubject: draft.subject, draftBody: draft.body },
      }),
    );
  });

  api.use((_req, _res, next) => next(new HttpError(404, "Rota não encontrada.")));

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) {
      res.status(422).json({ error: "Dados inválidos.", issues: error.issues });
      return;
    }
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error instanceof SyntaxError && "status" in error) {
      res.status(400).json({ error: "JSON inválido." });
      return;
    }
    console.error(error);
    res.status(500).json({ error: "Erro interno." });
  });

  return app;
}
