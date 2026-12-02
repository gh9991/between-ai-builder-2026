FROM node:22-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
WORKDIR /src/work-memory
COPY work-memory/package.json work-memory/package-lock.json ./
RUN npm ci
WORKDIR /src
COPY work-memory/ ./work-memory/
COPY docs/results/grace-monthly-contributions/ ./docs/results/grace-monthly-contributions/
COPY deploy/ ./deploy/
ARG APP_COMMIT=local
RUN npm --prefix work-memory run build && node deploy/package.mjs /src/public "$(if [ -f deploy/revision.txt ]; then cat deploy/revision.txt; else echo "$APP_COMMIT"; fi)"
# The pages beside the product: sign-in, LLM Wiki, Tasks and the team pages, and the data they read.
WORKDIR /src/site
COPY db/serve_public.py db/company_access.py db/access.py ./db/
COPY company-page/ ./company-page/
COPY company-archive/ ./company-archive/
COPY signin-page/ ./signin-page/
COPY memory-page/ ./memory-page/
COPY data/ ./data/
COPY work-memory/characters.js ./work-memory/characters.js
COPY work-memory/vendor/three.module.js work-memory/vendor/three.core.js ./work-memory/vendor/
# What the page loader calls the version of each archive: the hash of JSON.stringify(JSON.parse(file)).
RUN for f in data/users/*/archive.json; do node -e "const fs=require('fs'),c=require('crypto');process.stdout.write(c.createHash('sha256').update(JSON.stringify(JSON.parse(fs.readFileSync(process.argv[1],'utf8')))).digest('hex'))" "$f" > "$f.version"; done
RUN find . -type f \( -name '*.json' -o -name '*.js' -o -name '*.html' -o -name '*.css' \) -size +2k -exec gzip -k9 {} +
WORKDIR /src

FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production PORT=8080 PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 \
    BETWEEN_PUBLIC_DIR=/app/public BETWEEN_USERS_DIR=/app/data/users BETWEEN_DATA_DIR=/app/data BETWEEN_RELEASE_PORT=8081
WORKDIR /app
COPY --from=build --chown=node:node /src/public ./public
COPY --from=build --chown=node:node /src/site ./
COPY --chown=node:node deploy/server.mjs deploy/firestore.mjs deploy/archive.mjs ./
USER node
EXPOSE 8080
# deploy/server.mjs answers the single-user release and the Firestore archive on 8081; db/serve_public.py is the entry.
CMD ["sh", "-c", "PORT=$BETWEEN_RELEASE_PORT node server.mjs & exec python3 db/serve_public.py"]
