FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=build /app/.output .output
ENV NUXT_PULSAR_API_URL=http://pulsar:8080
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
