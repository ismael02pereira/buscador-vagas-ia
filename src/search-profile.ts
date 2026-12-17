import type { SearchProfile } from "./scoring.js";

/**
 * O que buscar e como pontuar. Um "*" no fim aceita qualquer terminação:
 * "integraç*" encontra "integração" e "integrações".
 */
export const searchProfile: SearchProfile = {
  maxAgeDays: 30,
  githubRepos: ["backend-br/vagas", "frontendbr/vagas"],
  // A Remotive pede poucas consultas por dia, então use poucos termos.
  remotiveTerms: ["laravel", "php"],
  keywords: {
    laravel: 30,
    php: 25,
    "full stack": 10,
    fullstack: 10,
    backend: 8,
    "back-end": 8,
    pleno: 10,
    remoto: 10,
    remote: 8,
    node: 4,
    nestjs: 5,
    mysql: 4,
    postgres: 4,
    postgresql: 4,
    docker: 4,
    "api*": 3,
    "integraç*": 5,
    "webhook*": 3,
  },
  titleBonus: { laravel: 15, php: 12, "full stack": 6, backend: 5 },
  titlePenalties: {
    estágio: 60,
    "estagiári*": 60,
    trainee: 40,
    júnior: 15,
    junior: 15,
    java: 10,
    ".net": 10,
    "c#": 10,
  },
};
