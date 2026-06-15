FROM node:22-alpine

WORKDIR /app

RUN npm install -g pnpm@10.24.0

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

EXPOSE 5174

ENV HOST=0.0.0.0
ENV PORT=5174

CMD ["pnpm", "run", "dev", "--host", "0.0.0.0", "--port", "5174"]