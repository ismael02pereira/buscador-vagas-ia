import request from "supertest";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildPrompt, type JobAssistant } from "../src/ai.js";
import { type AppDependencies, createApp } from "../src/app.js";
import { collectJobs } from "../src/collector.js";
import { createPrisma } from "../src/prisma.js";
import { searchProfile } from "../src/search-profile.js";
import type { CollectedJob, JobSource } from "../src/sources/types.js";

const prisma = createPrisma(process.env.TEST_DATABASE_URL ?? "");
const TOKEN = "token-de-teste-123";
const now = new Date("2026-03-15T12:00:00Z");

const job = (overrides: Partial<CollectedJob> = {}): CollectedJob => ({
  externalId: "teste:1",
  source: "Teste",
  title: "Dev PHP",
  company: "Acme",
  location: "Remoto",
  url: "https://example.com/1",
  description: "Vaga com Laravel",
  publishedAt: new Date("2026-03-10T12:00:00Z"),
  ...overrides,
});

const source = (...jobs: CollectedJob[]): JobSource => ({ name: "Teste", fetchJobs: async () => jobs });
const brokenSource: JobSource = {
  name: "Fora do ar",
  fetchJobs: async () => {
    throw new Error("HTTP 500");
  },
};

const collect = (...sources: JobSource[]) => collectJobs(prisma, sources, searchProfile, now);

const assistant: JobAssistant = {
  analyze: vi.fn(async () => ({ score: 42, summary: "Razoável", strengths: ["PHP"], gaps: ["AWS"] })),
  draftMessage: vi.fn(async () => ({ subject: "Vaga Dev PHP", body: "Olá!" })),
};

function api(overrides: Partial<AppDependencies> = {}) {
  const app = createApp({
    prisma,
    apiToken: TOKEN,
    assistant,
    collect: () => collect(source(job())),
    loadResume: async () => "Meu currículo",
    ...overrides,
  });
  return request.agent(app).set("Authorization", `Bearer ${TOKEN}`);
}

beforeEach(() => prisma.job.deleteMany());
afterAll(() => prisma.$disconnect());

describe("coleta", () => {
  it("não duplica vagas na mesma busca nem em buscas seguintes", async () => {
    expect(await collect(source(job()), source(job()))).toEqual({ found: 1, created: 1, failures: [] });
    expect(await collect(source(job()))).toEqual({ found: 1, created: 0, failures: [] });
  });

  it("mantém o status de uma vaga já descartada", async () => {
    await collect(source(job()));
    await prisma.job.updateMany({ data: { status: "DISCARDED" } });

    await collect(source(job()));

    expect((await prisma.job.findFirstOrThrow()).status).toBe("DISCARDED");
  });

  it("grava as outras fontes e informa a que falhou", async () => {
    expect(await collect(brokenSource, source(job()))).toEqual({
      found: 1,
      created: 1,
      failures: [{ source: "Fora do ar", message: "HTTP 500" }],
    });
  });

  it("não roda duas buscas ao mesmo tempo", async () => {
    let finish = () => {};
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const started = vi.fn(async () => {
      await pending;
      return { found: 0, created: 0, failures: [] };
    });
    const client = api({ collect: started });

    const first = client.post("/api/jobs/collect").then((response) => response.status);
    await vi.waitFor(() => expect(started).toHaveBeenCalled());
    await client.post("/api/jobs/collect").expect(409);
    finish();

    expect(await first).toBe(200);
  });
});

describe("API", () => {
  it("exige o token", async () => {
    await api().get("/api/jobs").set("Authorization", "Bearer errado").expect(401);
    await request(createApp({ prisma, apiToken: TOKEN, collect, loadResume: async () => null }))
      .get("/api/jobs")
      .expect(401);
  });

  it("lista por nota, com filtros", async () => {
    await collect(
      source(
        job({ externalId: "a", title: "Dev Java", description: "" }),
        job({ externalId: "b", title: "Dev Laravel" }),
      ),
    );

    const all = await api().get("/api/jobs").expect(200);
    expect(all.body.jobs.map((item: { title: string }) => item.title)).toEqual(["Dev Laravel", "Dev Java"]);

    expect((await api().get("/api/jobs?minScore=30")).body.total).toBe(1);
    expect((await api().get("/api/jobs?q=LARAVEL")).body.total).toBe(1);
    expect((await api().get("/api/jobs?status=APPLIED")).body.total).toBe(0);
    await api().get("/api/jobs?status=INVALIDO").expect(422);
  });

  it("altera o status e valida a entrada", async () => {
    await collect(source(job()));
    const { id } = await prisma.job.findFirstOrThrow();

    const response = await api().patch(`/api/jobs/${id}`).send({ status: "APPLIED" }).expect(200);

    expect(response.body.status).toBe("APPLIED");
    await api().patch(`/api/jobs/${id}`).send({ status: "X" }).expect(422);
    await api().get("/api/jobs/00000000-0000-4000-8000-000000000000").expect(404);
    await api().get("/api/jobs/abc").expect(422);
  });

  it("grava a análise e passa a ordenar pela nota da IA", async () => {
    await collect(source(job()));
    const { id, keywordScore } = await prisma.job.findFirstOrThrow();

    const { body } = await api().post(`/api/jobs/${id}/analysis`).expect(200);

    expect(body).toMatchObject({ score: 42, keywordScore, analysis: { gaps: ["AWS"] } });
    expect(assistant.analyze).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Dev PHP" }),
      "Meu currículo",
    );
  });

  it("grava o rascunho sem mudar o status da vaga", async () => {
    await collect(source(job()));
    const { id } = await prisma.job.findFirstOrThrow();

    const { body } = await api().post(`/api/jobs/${id}/draft`).expect(200);

    expect(body).toMatchObject({ draftSubject: "Vaga Dev PHP", draftBody: "Olá!", status: "NEW" });
  });

  it("explica o que falta configurar para usar a IA", async () => {
    await collect(source(job()));
    const { id } = await prisma.job.findFirstOrThrow();

    await api({ assistant: undefined }).post(`/api/jobs/${id}/analysis`).expect(503);
    await api({ loadResume: async () => null })
      .post(`/api/jobs/${id}/analysis`)
      .expect(409);
  });
});

it("o prompt separa o currículo do texto da vaga", () => {
  const prompt = buildPrompt(job({ company: null }), "PHP há 5 anos");

  expect(prompt).toContain("<curriculo>\nPHP há 5 anos\n</curriculo>");
  expect(prompt).toContain("Empresa: não informada");
});
