FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM ghcr.io/static-web-server/static-web-server:2
COPY --from=build /src/dist /public
ENV SERVER_ROOT=/public
ENV SERVER_PORT=80
ENV SERVER_FALLBACK_PAGE=/public/index.html
ENV SERVER_DIRECTORY_LISTING=false
