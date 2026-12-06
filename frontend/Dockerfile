FROM node:24-bookworm-slim
WORKDIR /app
COPY . .
RUN npm ci && npm run build -w frontend
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm","run","start","-w","frontend"]
