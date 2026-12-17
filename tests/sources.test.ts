import { afterEach, describe, expect, it, vi } from "vitest";
import { companyFromTitle, githubSource } from "../src/sources/github.js";
import { htmlToText } from "../src/sources/http.js";
import { remotiveSource } from "../src/sources/remotive.js";

const since = new Date("2026-03-01T00:00:00Z");

function mockFetch(body: unknown, status = 200) {
  const mock = vi.fn(async () => Response.json(body, { status }));
  vi.stubGlobal("fetch", mock);
  return mock;
}

afterEach(() => vi.unstubAllGlobals());

describe("GitHub", () => {
  const issue = {
    number: 1,
    title: "[Remoto] Dev PHP na Empresa X",
    html_url: "https://github.com/backend-br/vagas/issues/1",
    body: null,
    created_at: "2026-03-10T12:00:00Z",
    labels: [{ name: "Remoto" }, { name: "Pleno" }],
  };

  it("converte issues e ignora pull requests e vagas antigas", async () => {
    mockFetch([
      issue,
      { ...issue, number: 2, pull_request: {} },
      { ...issue, number: 3, created_at: "2026-01-01T00:00:00Z" },
    ]);

    const jobs = await githubSource("backend-br/vagas").fetchJobs(since);

    expect(jobs).toEqual([
      {
        externalId: "github:backend-br/vagas:1",
        source: "GitHub backend-br/vagas",
        title: issue.title,
        company: "Empresa X",
        location: "Remoto, Pleno",
        url: issue.html_url,
        description: "",
        publishedAt: new Date(issue.created_at),
      },
    ]);
  });

  it("para de paginar quando chega nas vagas antigas", async () => {
    const page = Array.from({ length: 100 }, (_, number) => ({ ...issue, number }));
    const fetchMock = mockFetch([...page.slice(1), { ...issue, created_at: "2026-01-01T00:00:00Z" }]);

    await githubSource("backend-br/vagas").fetchJobs(since);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falha quando a API responde com erro ou muda o formato", async () => {
    mockFetch({ message: "rate limit" }, 403);
    await expect(githubSource("a/b").fetchJobs(since)).rejects.toThrow("HTTP 403 em api.github.com");

    mockFetch([{ inesperado: true }]);
    await expect(githubSource("a/b").fetchJobs(since)).rejects.toThrow();
  });

  it.each([
    ["Dev PHP @ Acme", "Acme"],
    ["[Remoto] Backend na Empresa X", "Empresa X"],
    ["Dev PHP Pleno", null],
  ])("acha a empresa em %j", (title, company) => {
    expect(companyFromTitle(title)).toBe(company);
  });
});

it("Remotive: converte a vaga e limpa o HTML", async () => {
  mockFetch({
    jobs: [
      {
        id: 7,
        title: "PHP Developer",
        company_name: "Acme",
        candidate_required_location: "",
        url: "https://remotive.com/7",
        description: "<p>Laravel &amp; MySQL</p>",
        publication_date: "2026-03-10T12:00:00",
      },
    ],
  });

  const [job] = await remotiveSource("php").fetchJobs(since);

  expect(job).toMatchObject({
    externalId: "remotive:7",
    location: "Remoto, global",
    description: "Laravel & MySQL",
  });
});

it("htmlToText mantém as quebras de parágrafo e não decodifica duas vezes", () => {
  expect(htmlToText("<p>Um</p><ul><li>Dois</li></ul>&amp;lt;b")).toBe("Um\nDois\n&lt;b");
});
