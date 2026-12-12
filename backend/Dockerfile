FROM node:22-bookworm-slim

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY tsconfig*.json ./
COPY src ./src

# Prisma validates the schema during the build and expects DATABASE_URL to exist.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/epickem?schema=public"
RUN npm run build

EXPOSE 3000

# Apply schema changes and create the demo tournament before serving requests.
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && node dist/main.js"]
