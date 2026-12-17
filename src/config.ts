import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined);

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  API_TOKEN: z.string().min(16, "use pelo menos 16 caracteres"),
  PORT: z.coerce.number().default(3000),
  ANTHROPIC_API_KEY: optional,
  ANTHROPIC_MODEL: optional.transform((value) => value ?? "claude-sonnet-5-5"),
  GITHUB_TOKEN: optional,
  COLLECT_CRON: optional.transform((value) => value ?? "0 8 * * *"),
  RESUME_PATH: optional.transform((value) => value ?? "resume.md"),
});

export type Config = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Configuração inválida:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
