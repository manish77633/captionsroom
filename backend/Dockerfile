FROM node:24-bookworm-slim
WORKDIR /app
COPY . .
RUN npm ci
ENV NODE_ENV=production
USER node
EXPOSE 5000
CMD ["npm","run","start","-w","backend"]
