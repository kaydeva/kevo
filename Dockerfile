FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY server.js ./
COPY server ./server

ENV NODE_ENV=production
EXPOSE 8080

CMD ["node", "server.js"]
