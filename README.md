# Buscador de Vagas com IA

[![CI](https://github.com/ismael02pereira/buscador-vagas-ia/actions/workflows/ci.yml/badge.svg)](https://github.com/ismael02pereira/buscador-vagas-ia/actions/workflows/ci.yml)

Aplicação em **Node.js** e **TypeScript** que reúne vagas de APIs públicas, dá uma nota por palavras-chave e usa a **Claude** para comparar cada vaga com o currículo.

![Tela com a lista de vagas, a análise da IA e o rascunho da mensagem](docs/tela.png)

*Print com dados fictícios.*

> Projeto de portfólio, baseado em um módulo que criei para uso pessoal. A versão pública foi reescrita em TypeScript e não inclui dados pessoais.

## Problema que resolve

Procurar vaga todo dia significa abrir vários sites, reler anúncios repetidos e descobrir só no fim que a stack não combina. Aqui as vagas chegam juntas, sem repetição e ordenadas por compatibilidade.

## Funcionalidades

- Busca diária automática e busca manual.
- Fontes: issues de [backend-br/vagas](https://github.com/backend-br/vagas) e [frontendbr/vagas](https://github.com/frontendbr/vagas), e a API da [Remotive](https://remotive.com).
- Nota de 0 a 100 por palavras-chave, sem custo de IA.
- Análise com IA sob demanda: nota, pontos fortes e lacunas em relação ao currículo.
- Rascunho de mensagem de candidatura. **Nada é enviado automaticamente:** a pessoa revisa e envia.
- Filtros por texto, status e nota mínima.

## Stack

Node.js 22 · TypeScript · Express 5 · PostgreSQL 16 · Prisma 7 · Zod · API da Claude (Anthropic) · Vitest · Biome · Docker · GitHub Actions

## Arquitetura

```mermaid
flowchart LR
    Agenda[Agendador ou botão] --> Coleta[Coletor]
    GitHub[API do GitHub] --> Coleta
    Remotive[API da Remotive] --> Coleta
    Coleta --> Nota[Nota por palavras-chave]
    Nota --> DB[(PostgreSQL)]
    Tela[Tela web] --> API[API Express]
    API --> DB
    API -->|sob demanda| IA[Claude]
```

| Arquivo | Responsabilidade |
|---|---|
| `src/sources/` | Uma fonte de vagas por arquivo, todas com a mesma interface |
| `src/scoring.ts` | Nota por palavras-chave |
| `src/collector.ts` | Junta as fontes, remove repetidas e grava |
| `src/ai.ts` | Prompts e chamadas à Claude |
| `src/app.ts` | Rotas, autenticação e validação |
| `src/search-profile.ts` | O que buscar e o peso de cada termo |

## Decisões técnicas

- **A IA só roda quando alguém pede.** A nota por palavras-chave ordena a lista de graça, e a análise fica para as vagas que interessam.
- **Resposta da IA com formato garantido.** A chamada usa saída estruturada com um schema Zod, e recusas e erros viram mensagens claras.
- **Texto da vaga é tratado como não confiável.** O prompt separa a vaga do currículo e manda ignorar instruções dentro dela, a tela nunca usa `innerHTML`, e a IA não executa nenhuma ação.
- **Uma fonte fora do ar não derruba a busca.** As outras são gravadas, e a falha aparece no resultado.
- **Busca por palavra inteira.** "java" não encontra "javascript", e "api" não encontra "capital".
- **Só APIs públicas.** Nenhuma fonte depende de ler o HTML de outro site.

## Como rodar

Você só precisa do Docker.

```bash
git clone https://github.com/ismael02pereira/buscador-vagas-ia.git
cd buscador-vagas-ia
cp .env.example .env                 # preencha API_TOKEN
cp resume.example.md resume.md       # troque pelo seu currículo

docker compose up -d --build
```

Abra http://localhost:3000 e informe o `API_TOKEN` do `.env`. Se a porta estiver em uso, rode com `APP_PORT=3001`.

Para usar a IA, preencha `ANTHROPIC_API_KEY`. O currículo é enviado à API da Anthropic apenas quando você pede uma análise ou um rascunho. O `.env` e o `resume.md` ficam fora do Git.

### Testes

```bash
docker compose run --rm app npm test
```

Os testes usam um PostgreSQL de verdade, em um banco separado. As chamadas às fontes e à IA são simuladas, então rodam sem internet e sem chave.

## API

Todas as rotas exigem `Authorization: Bearer <API_TOKEN>`.

| Método | Rota | Descrição |
|---|---|---|
| GET | `/api/jobs?status=NEW&minScore=40&q=laravel&page=1` | Lista as vagas |
| GET | `/api/jobs/:id` | Mostra uma vaga |
| PATCH | `/api/jobs/:id` | Altera o status |
| POST | `/api/jobs/collect` | Busca vagas novas |
| POST | `/api/jobs/:id/analysis` | Compara a vaga com o currículo |
| POST | `/api/jobs/:id/draft` | Escreve o rascunho da mensagem |

## O que eu melhoraria

- Medir a qualidade da análise com um conjunto de vagas avaliadas à mão.
- Permitir ajustar os pesos das palavras-chave pela tela.
- Incluir outras fontes com API pública.

## Licença

[MIT](LICENSE)
