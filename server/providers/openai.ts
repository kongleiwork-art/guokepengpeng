import { setTimeout as wait } from 'node:timers/promises';
import { config } from '../config.ts';

type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' } };

type CompletionMessage = { role: 'developer' | 'user' | 'assistant'; content: string | ContentPart[] };
type CompletionRequest = {
  model: string;
  messages: CompletionMessage[];
  max_completion_tokens: number;
  stream?: boolean;
  response_format?: { type: 'json_object' };
};

export function requestOpenAICompletion(request: CompletionRequest, signal: AbortSignal) {
  return fetch(config.openaiApiBase + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + config.openaiApiKey,
    },
    body: JSON.stringify({
      ...request,
      store: false,
      ...(/^gpt-6\.2-/i.test(request.model) ? { reasoning_effort: 'low' } : {}),
    }),
    signal,
  });
}

export function openAICompletionError(status: number, label: string) {
  if (status === 401 || status === 403) {
    return Object.assign(new Error(`${label}的服务权限异常，请联系工坊`), { code: 'PROVIDER_ACCESS_DENIED', status: 503 });
  }
  if (status === 402 || status === 429) {
    return Object.assign(new Error(`${label}额度不足或请求过于频繁，请稍后重试`), { code: 'PROVIDER_QUOTA', status: 503 });
  }
  return Object.assign(new Error(`${label}暂时不可用（HTTP ${status}）`), { code: 'PROVIDER_ERROR', status: 502 });
}

type Completion = {
  choices?: Array<{ finish_reason?: string; message?: { content?: unknown; refusal?: unknown } }>;
};

class InvalidCompletion extends Error {
  readonly code = 'PROVIDER_ERROR';
  readonly status = 502;
  readonly retryable: boolean;

  constructor(message: string, retryable = true) {
    super(message);
    this.retryable = retryable;
  }
}

function readJsonCompletion<T>(payload: Completion, label: string): T {
  const choice = payload?.choices?.[0];
  if (choice?.finish_reason === 'content_filter' || choice?.message?.refusal) {
    throw new InvalidCompletion(`${label}未返回可用结果`, false);
  }
  if (choice?.finish_reason === 'length') throw new InvalidCompletion(`${label}返回的结果不完整`);
  const text = choice?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new InvalidCompletion(`${label}未返回有效结果`);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, '$1'));
  } catch {
    throw new InvalidCompletion(`${label}返回的格式无效`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new InvalidCompletion(`${label}返回的格式无效`);
  }
  return parsed as T;
}

const CONNECTION_TIMEOUT_CODES = new Set(['ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT']);
const CONNECTION_ERROR_CODES = new Set([
  ...CONNECTION_TIMEOUT_CODES, 'ECONNRESET', 'ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'EAI_AGAIN', 'ENOTFOUND',
]);

function transportCode(error: unknown): string {
  const failure = error as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = failure?.cause?.code ?? failure?.code;
  return typeof code === 'string' ? code : error instanceof Error ? error.name : 'unknown';
}

export async function requestOpenAIJson<T>(
  system: string,
  user: CompletionMessage['content'],
  { model, label, maxTokens, attemptTimeoutsMs }: {
    model: string;
    label: string;
    maxTokens: number;
    attemptTimeoutsMs: readonly [number, number];
  },
): Promise<T> {
  const request: CompletionRequest = {
    model,
    messages: [{ role: 'developer', content: system }, { role: 'user', content: user }],
    response_format: { type: 'json_object' },
    max_completion_tokens: maxTokens,
  };

  for (let attempt = 0; ; attempt++) {
    const signal = AbortSignal.timeout(attemptTimeoutsMs[attempt]);
    let response: Response | undefined;
    try {
      response = await requestOpenAICompletion(request, signal);
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        throw openAICompletionError(response.status, label);
      }
      return readJsonCompletion<T>(await response.json(), label);
    } catch (error) {
      const code = transportCode(error);
      const timedOut = signal.aborted || response?.status === 408 || response?.status === 504 || CONNECTION_TIMEOUT_CODES.has(code);
      const connectionFailed = CONNECTION_ERROR_CODES.has(code) || error instanceof TypeError;
      const upstreamFailed = [500, 502, 503].includes(response?.status ?? 0);
      const incomplete = error instanceof InvalidCompletion && error.retryable;
      if (attempt === 0 && (timedOut || connectionFailed || upstreamFailed || incomplete)) {
        console.warn('[openai] retrying', label, incomplete ? 'incomplete output' : response?.status ?? code);
        await wait(250);
        continue;
      }
      if (!timedOut && typeof (error as { status?: unknown })?.status === 'number') throw error;
      console.warn('[openai] request failed', label, code);
      const message = timedOut ? `${label}重试后仍超时，可以稍后重试` : `暂时无法连接${label}服务，请重试`;
      throw Object.assign(new Error(message), { code: timedOut ? 'PROVIDER_TIMEOUT' : 'PROVIDER_ERROR', status: timedOut ? 504 : 502 });
    }
  }
}
