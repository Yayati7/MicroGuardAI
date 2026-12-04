FROM nginx:1.27-alpine
RUN rm /etc/nginx/conf.d/default.conf
COPY security-headers.inc locations.inc /etc/nginx/conf.d/
COPY http.conf /etc/nginx/conf.d/default.conf
# compose can mount ssl.conf over default.conf (NGINX_CONF in .env)
EXPOSE 80 443
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
