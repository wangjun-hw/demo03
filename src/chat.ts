/**
 * CLI entry point.
 *
 * Usage:
 *   npm run chat -- "你好，介绍一下你自己"   # one-shot
 *   npm run chat                            # interactive REPL (/exit to quit)
 */
import { createInterface } from 'node:readline/promises';

import { ask, buildAgent, type Agent } from './agent.js';
import { createChatModel } from './model.js';

/** Keep the conversation in one thread so the agent remembers earlier turns. */
const THREAD_ID = process.env.THREAD_ID || `cli-${Date.now()}`;

function createAgent(): Agent {
  return buildAgent(createChatModel());
}

async function main(): Promise<void> {
  const question = process.argv.slice(2).join(' ').trim();
  let agent: Agent;

  try {
    agent = createAgent();
  } catch (error) {
    console.error(`[demo03] ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }

  if (question) {
    console.log(await ask(agent, question, THREAD_ID));
    return;
  }

  console.log('LangGraph agent ready. Type /exit to quit.\n');
  const rl = createInterface({ input: process.stdin, output: process.stdout });

  for await (const line of rl) {
    const message = line.trim();
    if (!message) {
      continue;
    }
    if (message === '/exit' || message === 'exit' || message === 'quit') {
      break;
    }
    try {
      console.log(`Agent: ${await ask(agent, message, THREAD_ID)}\n`);
    } catch (error) {
      console.error(`Agent error: ${error instanceof Error ? error.message : String(error)}\n`);
    }
  }

  rl.close();
}

await main();
