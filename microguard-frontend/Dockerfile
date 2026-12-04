# ---- build the production Angular bundle ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN node node_modules/@angular/cli/bin/ng build --configuration production

# ---- static files only; nginx (separate container) serves + reverse-proxies ----
FROM nginx:1.27-alpine
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /app/dist/microguard-frontend/browser /usr/share/nginx/html
# This image is also usable on its own: SPA fallback config (compose mounts the full proxy config over it)
COPY nginx.standalone.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
