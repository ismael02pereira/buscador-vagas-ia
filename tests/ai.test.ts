import { afterEach, expect, it, vi } from "vitest";
import { claudeAssistant } from "../src/ai.js";

const job = { title: "Dev PHP", company: "Acme", location: "Remoto", description: "Laravel" };
const analysis = { score: 130, summary: "Boa", strengths: ["PHP"], gaps: [] };

/** Responde no formato da API da Anthropic, sem sair para a rede. */
function mockClaude(message: object, status = 200) {
  const mock = vi.fn(async (_url: unknown, _init?: RequestInit) => Response.json(message, { status }));
  vi.stubGlobal("fetch", mock);
  return mock;
}

const message = (text: string, stopReason = "end_turn") => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "modelo-de-teste",
  content: text ? [{ type: "text", text }] : [],
  stop_reason: stopReason,
  usage: { input_tokens: 1, output_tokens: 1 },
});

const assistant = () => claudeAssistant({ apiKey: "chave-de-teste", model: "modelo-de-teste" });

afterEach(() => vi.unstubAllGlobals());

it("lê a resposta estruturada e limita a nota a 100", async () => {
  const fetchMock = mockClaude(message(JSON.stringify(analysis)));

  expect(await assistant().analyze(job, "PHP")).toEqual({ ...analysis, score: 100 });

  const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
  expect(body).toMatchObject({
    model: "modelo-de-teste",
    output_config: { format: { type: "json_schema" } },
  });
});

it("avisa quando o modelo recusa o pedido", async () => {
  mockClaude(message("", "refusal"));

  await expect(assistant().analyze(job, "PHP")).rejects.toMatchObject({ status: 502 });
});

it("esconde o detalhe de erros da API", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  mockClaude({ type: "error", error: { type: "authentication_error", message: "segredo interno" } }, 401);

  await expect(assistant().draftMessage(job, "PHP")).rejects.toThrow("A IA não respondeu. Tente de novo.");
});
