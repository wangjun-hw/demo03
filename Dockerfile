# demo03 — LangChain + LangGraph agent served by the AgentArts runtime.
#
# Build:  docker build -t demo03:1.0.0 .
# Run:    docker run -d --name demo03 -p 8080:8080 \
#           -e OPENAI_API_KEY=sk-... \
#           -e OPENAI_BASE_URL=https://api.deepseek.com/v1 \
#           -e OPENAI_MODEL_NAME=deepseek-v4-pro \
#           demo03:1.0.0
#
# Endpoints served by dist/index.js:
#   POST /invocations  {"message":"你好","thread_id":"t1"} -> {"response":"...","thread_id":"t1"}
#   GET  /ping         health probe: always HTTP 200, status in the JSON body
#
# The API key is supplied at run time and never baked into the image: `.env` is
# excluded by .dockerignore and variables set with `-e` take precedence over it.

# --------------------------------------------------------------- build stage
FROM node:22-slim AS build

WORKDIR /app

# Dependencies first, so this layer is cached until package.json changes.
COPY .npmrc ./
COPY package.json ./
RUN npm install --registry=https://registry.npmmirror.com --no-audit --no-fund

# Compile src/ -> dist/ (tsc comes from devDependencies).
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ------------------------------------------------------------- runtime stage
FROM node:22-slim AS runtime

# Environment read by the AgentArts runtime at boot (src/index.ts):
#   PORT              listen port; the SDK defaults to 8080 as well
#   AGENTARTS_BIND_IP listen address; 0.0.0.0 = all interfaces (bind all, 全 0).
#                     The SDK resolves the host as
#                       AGENTARTS_BIND_IP > HOST > container NIC > 127.0.0.1,
#                     so without this the server would only be reachable from
#                     inside the container and `-p` mapping would fail
#   HOST              same address, for tooling that only knows $HOST
#   DOCKER_CONTAINER  marks a container for the runtime's host detection
#   OPENAI_*          model endpoint, injected at run time with `-e`
ENV NODE_ENV=production \
    DOCKER_CONTAINER=true \
    AGENTARTS_BIND_IP=0.0.0.0 \
    HOST=0.0.0.0 \
    PORT=8080

WORKDIR /app

# Production dependencies only: every runtime import is a dependency
# (typescript/tsx/@types/node are devDependencies and stay out of the image).
COPY --chown=node:node package.json ./
RUN npm install --registry=https://registry.npmmirror.com --omit=dev --no-audit --no-fund

# Compiled output only; src/, tsconfig.json and the toolchain are not shipped.
COPY --from=build --chown=node:node /app/dist ./dist

# node:*-slim already provides a non-root `node` user (uid/gid 1000); creating
# `appuser` with the same ids fails with "GID '1000' is not unique", so reuse it.
# uid stays 1000, which is what the AgentArts Dockerfile template targets.
USER node

EXPOSE 8080

# /ping answers HTTP 200 even when unhealthy (the status lives in the body), so
# the probe inspects `status` instead of the HTTP status code.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/ping').then(r=>r.json()).then(j=>process.exit(j.status==='Healthy'||j.status==='HealthyBusy'?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]
