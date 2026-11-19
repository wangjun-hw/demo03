/**
 * LangGraph agent definition.
 *
 * The simplest possible LangGraph agent: one node that calls a chat model over
 * a `MessagesAnnotation` state. Conversation state is checkpointed by thread id
 * with `MemorySaver`, so a second `invoke` with the same `thread_id` continues
 * the conversation.
 */
import type { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { HumanMessage, SystemMessage, type BaseMessage } from '@langchain/core/messages';
import { END, MemorySaver, MessagesAnnotation, START, StateGraph } from '@langchain/langgraph';

/** System prompt given to the model. */
export const SYSTEM_PROMPT = 'You are a helpful assistant. Answer concisely.';

/** Extract plain text from a LangChain message (string or content-block array). */
export function messageText(message: BaseMessage | undefined): string {
  const content = message?.content;
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : ((part as { text?: string }).text ?? '')))
      .join('');
  }
  return content === undefined || content === null ? '' : String(content);
}

/** Build the compiled graph: START -> agent -> END, with per-thread memory. */
export function buildAgent(model: BaseChatModel) {
  const callModel = async (state: typeof MessagesAnnotation.State) => {
    const response = await model.invoke([new SystemMessage(SYSTEM_PROMPT), ...state.messages]);
    return { messages: [response] };
  };

  return new StateGraph(MessagesAnnotation)
    .addNode('agent', callModel)
    .addEdge(START, 'agent')
    .addEdge('agent', END)
    .compile({ checkpointer: new MemorySaver() });
}

/** Compiled graph type, derived from {@link buildAgent}. */
export type Agent = ReturnType<typeof buildAgent>;

/** Send one user message to the agent and return its reply. */
export async function ask(agent: Agent, message: string, threadId: string): Promise<string> {
  const result = await agent.invoke(
    { messages: [new HumanMessage(message)] },
    { configurable: { thread_id: threadId } },
  );
  return messageText(result.messages.at(-1));
}
