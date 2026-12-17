FROM node:22-alpine

RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci --no-fund --no-audit && npx prisma generate && npm cache clean --force

COPY . .
RUN npm run build

# O Vitest grava um arquivo temporário ao lado da configuração.
RUN chown node:node /app

USER node
EXPOSE 3000
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/server.js"]
