FROM node:26-slim AS construir
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26-slim
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0
COPY --from=construir /app/.next/standalone ./
COPY --from=construir /app/.next/static ./.next/static
USER node
CMD ["node", "server.js"]
