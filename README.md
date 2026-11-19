# demo03 — 最简单的 LangChain + LangGraph Agent（TypeScript）

单节点 LangGraph 图：`START → agent → END`，由 `MemorySaver` 按 `thread_id` 保存对话历史。
模型通过任何 OpenAI 兼容接口接入（`OPENAI_*` 环境变量）。

## 快速开始

```bash
npm install            # 首次
cp .env.example .env   # 填入 OPENAI_API_KEY（非 OpenAI 服务再填 BASE_URL / MODEL_NAME）

npm run chat -- "你好，用一句话介绍你自己"   # 单轮
npm run chat                                 # 交互式多轮（/exit 退出）
```

`npm run verify` 不需要 API Key：用 LangChain 的 `FakeListChatModel` 在本地验证图能跑通、
回复能回传、并且同一 `thread_id` 能记住历史。

## 目录结构

| 文件 | 作用 |
|---|---|
| `src/agent.ts` | 图定义：`buildAgent(model)`、`ask(agent, message, threadId)`、`SYSTEM_PROMPT` |
| `src/model.ts` | 从 `OPENAI_*` / `.env` 构造 `ChatOpenAI` |
| `src/index.ts` | CLI：单轮或交互式 REPL |
| `src/server.ts` | 可选：用 AgentArts Runtime 暴露 `POST /invocations` |
| `src/verify.ts` | 离线自检（`npm run verify`） |
| `Dockerfile` | 镜像构建：两阶段，编译 `src/` → 运行镜像只带 `dist/` 与生产依赖 |
| `.dockerignore` | 构建上下文：排除 `node_modules`、`dist`、`.env` |
| `docker-compose.yml` | 可选：`docker compose up -d --build`，配置从 `.env` 读取 |

## 核心代码

```ts
const callModel = async (state: typeof MessagesAnnotation.State) => {
  const response = await model.invoke([new SystemMessage(SYSTEM_PROMPT), ...state.messages]);
  return { messages: [response] };
};

const graph = new StateGraph(MessagesAnnotation)
  .addNode('agent', callModel)
  .addEdge(START, 'agent')
  .addEdge('agent', END)
  .compile({ checkpointer: new MemorySaver() });
```

## HTTP 方式（可选）

```bash
npm run serve            # 默认 0.0.0.0:8080，可用 PORT 覆盖
curl -X POST http://127.0.0.1:8080/invocations \
     -H 'Content-Type: application/json' \
     -d '{"message":"你好","thread_id":"t1"}'
# {"response":"...","thread_id":"t1"}
```

同一个 `thread_id` 连续调用即可保持上下文；省略时使用运行时的 session id。

## Docker 部署

```bash
docker build -t demo03:1.0.0 .
docker run -d --name demo03 -p 8080:8080 \
  -e OPENAI_API_KEY=sk-... \
  -e OPENAI_BASE_URL=https://api.deepseek.com/v1 \
  -e OPENAI_MODEL_NAME=deepseek-v4-pro \
  demo03:1.0.0

curl -X POST http://127.0.0.1:8080/invocations \
     -H 'Content-Type: application/json' \
     -d '{"message":"你好","thread_id":"t1"}'
# {"response":"...","thread_id":"t1"}

curl -s http://127.0.0.1:8080/ping      # {"status":"Healthy",...}
```

`OPENAI_*` 在运行时用 `-e` 注入，不打进镜像（`.dockerignore` 已排除 `.env`；同时设置的
环境变量优先级高于 `.env`）。也可以直接用同目录的 `docker-compose.yml`，它从 `.env` 读取配置：

```bash
docker compose up -d --build
docker compose logs -f
docker compose down
```

镜像要点：

- 两阶段构建：`build` 阶段装全量依赖并 `npm run build`，运行镜像只带 `dist/` 和生产依赖（`--omit=dev`）。
- 以镜像自带的非 root 用户 `node`（uid/gid 1000）运行，暴露 `8080`。
- 构建走 npmmirror：`build` 阶段复制 `.npmrc`，两个阶段都显式带 `--registry`；
  换源时改这两处即可。
- 健康检查走 `GET /ping`：该接口即使不健康也返回 HTTP 200，状态在 JSON 的 `status` 字段里，
  因此探针检查的是 `Healthy` / `HealthyBusy` 而不是状态码。
- 全 0 监听：`src/index.ts` 默认绑 `0.0.0.0`，Dockerfile 再显式设 `AGENTARTS_BIND_IP=0.0.0.0`
  与 `HOST=0.0.0.0` 双保险；只想本机访问时设 `AGENTARTS_BIND_IP=127.0.0.1`。
  启动日志会打印 `listening on 0.0.0.0:8080`，可用 `docker logs demo03 | grep -i listening` 确认。

## 脚本

| 命令 | 说明 |
|---|---|
| `npm run chat` / `npm run dev` | 交互式聊天 / 监听热重载 |
| `npm run serve` | 启动 HTTP 服务 |
| `npm run verify` | 离线验证图（无需 Key） |
| `npm run typecheck` | 类型检查 |
| `npm run build` / `npm start` | 编译到 `dist/` / 运行编译产物 |
| `npm run clean` | 删除 `dist/` |
