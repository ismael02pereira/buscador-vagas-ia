import { describe, expect, it } from "vitest";
import { containsTerm, scoreJob } from "../src/scoring.js";
import { searchProfile } from "../src/search-profile.js";

describe("containsTerm", () => {
  it.each([
    ["Dev PHP Pleno", "php", true],
    ["Vaga de PHP/Laravel", "laravel", true],
    ["Integrações com ERPs", "integraç*", true],
    ["Experiência com C# e .NET", "c#", true],
    ["Experiência com C# e .NET", ".net", true],
    ["JavaScript e TypeScript", "java", false],
    ["Capital humano", "api*", false],
    ["Estágios abertos", "estágio", false],
  ])("em %j, procurar %j devolve %s", (text, term, expected) => {
    expect(containsTerm(text, term)).toBe(expected);
  });
});

describe("scoreJob", () => {
  const score = (title: string, description = "") =>
    scoreJob({ title, location: null, description }, searchProfile).score;

  it("soma palavras-chave e bônus do título", () => {
    const result = scoreJob({ title: "Dev PHP", location: "Remoto", description: "MySQL" }, searchProfile);

    expect(result).toEqual({ score: 25 + 12 + 10 + 4, keywords: ["php", "remoto", "mysql"] });
  });

  it("dá mais peso a Laravel no título do que na descrição", () => {
    expect(score("Dev Laravel")).toBeGreaterThan(score("Dev", "Laravel"));
  });

  it("penaliza vagas de estágio sem ficar negativa", () => {
    expect(score("Estágio em PHP")).toBe(0);
  });

  it("não penaliza Java quando a vaga é de JavaScript", () => {
    expect(score("Backend JavaScript")).toBe(score("Backend"));
  });

  it("limita a nota a 100", () => {
    expect(score("PHP Laravel Full Stack Backend", "pleno remoto docker mysql api")).toBe(100);
  });
});
