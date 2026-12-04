location = /healthz { access_log off; return 200 "ok"; }

# REST API -> Spring Cloud Gateway (JWT is validated there)
location /api/ {
  set $gateway http://gateway-service:8080;
  proxy_pass $gateway;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_connect_timeout 10s;
  proxy_read_timeout 300s;          # "Generate fix" can take a minute or more (LLM)
}

# Keycloak admin console and master realm are NOT exposed publicly (use an SSH tunnel to 127.0.0.1:8180)
location ~ ^/auth/(admin|realms/master|metrics|health) { return 404; }

location /auth/ {
  set $keycloak http://keycloak:8080;
  proxy_pass $keycloak;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
  proxy_set_header X-Forwarded-Host $host;
  proxy_set_header X-Forwarded-Port $server_port;
  proxy_buffer_size 128k;
  proxy_buffers 4 256k;
  proxy_busy_buffers_size 256k;
}

# Angular static files
location / {
  set $frontend http://frontend:80;
  proxy_pass $frontend;
  proxy_set_header Host $host;
}
