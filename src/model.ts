/**
 * Chat model wiring.
 *
 * Any OpenAI-compatible endpoint works: set `OPENAI_API_KEY` plus, when the
 * provider is not OpenAI itself, `OPENAI_BASE_URL` and `OPENAI_MODEL_NAME`
 * (see `.env.example`). Values are read from the environment or a local `.env`.
 */
import { existsSync } from 'node:fs';

import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { ChatOpenAI } from '@langchain/openai';

/** Load `.env` from the current working directory, when present. */
export function loadDotEnv(): void {
  if (existsSync('.env')) {
    process.loadEnvFile('.env');
  }
}

/** Create the chat model configured through `OPENAI_*` environment variables. */
export function createChatModel(): BaseChatModel {
  loadDotEnv();

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'OPENAI_API_KEY is not set. Copy .env.example to .env and fill in your API key ' +
        '(any OpenAI-compatible endpoint works: set OPENAI_BASE_URL and OPENAI_MODEL_NAME too).',
    );
  }

  const baseURL = process.env.OPENAI_BASE_URL?.trim();

  return new ChatOpenAI({
    model: process.env.OPENAI_MODEL_NAME?.trim() || 'gpt-4o-mini',
    apiKey,
    temperature: 0,
    ...(baseURL ? { configuration: { baseURL } } : {}),
  });
}
