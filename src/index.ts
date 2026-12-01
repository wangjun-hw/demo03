/**
 * Optional HTTP entry point: serve the same agent through the AgentArts runtime.
 *
 *   npm run serve
 *   curl -X POST http://127.0.0.1:8080/invocations \
 *        -H 'Content-Type: application/json' \
 *        -d '{"message":"你好"}'
 */
import { AgentArtsRuntimeApp, PingStatus, type RequestContext } from '@huaweicloud/agentarts-sdk';

import { ask, buildAgent, type Agent } from './agent.js';
import { createChatModel } from './model.js';

const app = new AgentArtsRuntimeApp();

/** The graph is built lazily so a missing API key fails per request, not at boot. */
let agentPromise: Promise<Agent> | null = null;

function getAgent(): Promise<Agent> {
  agentPromise ??= Promise.resolve().then(() => buildAgent(createChatModel()));
  return agentPromise;
}

app.entrypoint(async (payload: Record<string, any>, context?: RequestContext) => {
  const message = String(payload?.message ?? '');
  if (!message) {
    return { error: 'message is required' };
  }

  const threadId = String(payload?.thread_id ?? context?.sessionId ?? 'default');
  const agent = await getAgent();
  return { response: await ask(agent, message, threadId), thread_id: threadId };
});

app.ping(() => {
  return PingStatus.HEALTHY;
});

const port = Number(process.env.PORT ?? 8080);

// Bind all interfaces (0.0.0.0) by default, so the port is reachable through
// Docker's `-p` mapping as well as from other hosts. Override when needed, e.g.
// AGENTARTS_BIND_IP=127.0.0.1 to restrict the server to localhost.
const host = process.env.AGENTARTS_BIND_IP?.trim() || process.env.HOST?.trim() || '0.0.0.0';

app.run(host, port);
