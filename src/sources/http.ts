import type { ZodType } from "zod";

/** Busca um JSON e valida o formato: se a API mudar, o erro aparece aqui e não no banco. */
export async function getJson<T>(url: string, schema: ZodType<T>, headers: Record<string, string> = {}) {
  const response = await fetch(url, {
    headers: { "User-Agent": "buscador-vagas-ia", Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} em ${new URL(url).hostname}`);
  return schema.parse(await response.json());
}

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
};

export function htmlToText(html: string): string {
  return html
    .replace(/<br\s*\/?>|<\/(p|li|div|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (_, entity: string) => ENTITIES[entity] ?? "")
    .replace(/[ \t]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}
