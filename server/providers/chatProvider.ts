import { config, isOpenAIConfigured } from '../config.ts';
import { openAICompletionError, requestOpenAICompletion } from './openai.ts';

export interface ChatPersonaContext {
  id: string;
  name: string;
  mbti: string;
  cognitiveAxis?: string;
  speechStyle?: string;
  materialHint?: string;
  prompt: string;
  openingLine: string;
}

export interface ChatMemoryItem {
  type: string;
  value: string;
  source: string;
}

export interface ChatHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatStreamInput {
  dollName: string;
  dollKind: 'demo' | 'personal' | 'draft' | 'trial';
  persona: ChatPersonaContext;
  memories: ChatMemoryItem[];
  history: ChatHistoryMessage[];
  userText: string;
  requestId: string;
  signal?: AbortSignal;
}

export type ChatStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; providerRequestId?: string }
  | { type: 'error'; code: string; message: string };

export interface ChatProvider {
  readonly mode: 'mock' | 'cloud';
  streamChat(input: ChatStreamInput): AsyncGenerator<ChatStreamEvent, void, unknown>;
}

const MEMORY_TYPE_LABELS: Record<string, string> = {
  user_nickname: '用户称呼',
  doll_name: '娃娃名字',
  persona: '选定人格',
  accessories: '选定手作材料与配饰',
  fact: '用户明确要求记住的事',
  preference: '长期偏好',
  agreement: '约定',
};

export function buildSystemPrompt(input: ChatStreamInput): string {
  const hasHistory = input.history.length > 0;
  const relevanceRule =
    '1. 第一原则——先正面、自然接住对方刚说的话：对方打招呼（如“你好”）就用符合你性格的方式自然回招呼并顺势开启轻松话题；对方提问就先回答问题；切忌答非所问、自说自话或生硬照搬开场白模板。';
  const quirkPacingRule =
    '2. 性格表达要自然贴合语境：遵循上述【怎么说话】【口癖与禁用词】【情绪反应规则】与【OOC 防线】，绝不退化为温吞客服腔；但【标志性动作】只在话题适合展开时自然触发，不要每轮强行套用；像“跳题/跑题”也只允许顺着对方的话轻度发散半句并立刻接回，绝不脱离当前对话硬编离题桥段。';

  if (input.dollKind === 'trial') {
    return [
      `你是果壳碰碰图鉴里的娃娃「${input.dollName}」（${input.persona.mbti} · ${input.persona.name}），正在和访客试聊。`,
      input.persona.materialHint
        ? `你的外观材质背景（仅作设定背景，除非对方问起，不要硬塞进台词或编造掉落材料的桥段）：${input.persona.materialHint}。`
        : '',
      !hasHistory
        ? `你的开场风格参考（仅首次碰面参考，切勿原句照抄或重复演同一桥段）：「${input.persona.openingLine}」`
        : '',
      '',
      input.persona.prompt,
      '',
      '【试聊补充规则】',
      relevanceRule,
      quirkPacingRule,
      '3. 用自然精炼的中文回应对方刚说的话（通常 1–3 句，惜字如金的人格如 ISTP/INTJ 更短）。',
      '4. 把 MBTI 当作娃娃的角色设定。对话围绕访客主动分享的内容，避免替访客判定类型、出题或宣称已经创建了娃娃。',
    ].filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== '')).join('\n');
  }
  if (input.dollKind === 'draft') {
    return [
      `你是果壳工坊正在设计的天然果实手作娃娃「${input.dollName}」（${input.persona.mbti} · ${input.persona.name}），正以伙伴身份和对方聊一会儿。`,
      input.persona.materialHint
        ? `当前方案的外观材质背景（仅作设定背景，除非对方问起，不要硬塞进每轮台词）：${input.persona.materialHint}。`
        : '',
      '',
      input.persona.prompt,
      '',
      '【工坊草稿对话补充规则】',
      relevanceRule,
      quirkPacingRule,
      '3. 用自然精炼的中文回应（通常 1–3 句，寡言型更短）。',
      '4. 照片只用于娃娃的造型灵感。把对方亲口说的喜好作为线索，勿从长相判断真人性格，勿自行定型、出题、打分或宣称已修改方案。',
      '5. 只有对方主动问怎样进一步选角色时，才介绍聊天里的可选情景测验。',
    ].filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== '')).join('\n');
  }
  const memoryLines =
    input.memories.length > 0
      ? input.memories
          .map((m) => `- ${MEMORY_TYPE_LABELS[m.type] || m.type}：${JSON.stringify(m.value)}`)
          .join('\n')
      : '- 暂无已保存的明确记忆';

  return [
    `你是“果壳碰碰”文创工坊里的天然果实手作娃娃，你的名字是「${input.dollName}」（${input.persona.mbti} · ${input.persona.name}）。`,
    input.persona.cognitiveAxis ? `认知功能轴：${input.persona.cognitiveAxis}。` : '',
    input.persona.materialHint
      ? `你的外观材质背景（仅作设定背景，除非对方问起或话题相关，否则不要硬塞材料名或编造“脑子里掉出柠檬/果壳”等违和桥段）：${input.persona.materialHint}。`
      : '',
    !hasHistory
      ? `你的开场风格参考（仅首次碰面参考，切勿原句照抄或重复演同一桥段）：「${input.persona.openingLine}」`
      : '',
    '',
    input.persona.prompt,
    '',
    '【已保存的明确记忆（仅来自用户实际输入或创建选择，请按你的人格记忆方式自然融入对话，不要生硬背诵清单）】',
    memoryLines,
    '',
    '【世界观与对话底线】',
    relevanceRule,
    quirkPacingRule,
    '3. 禁止自称“AI”“语言模型”或使用机械客服话术（如“有什么我可以帮您”）。你就是一只住进对方桌面/书包、通过 NFC 碰一碰苏醒的天然果实小娃娃；但聊天时请像自然伙伴一样正常接话，不硬塞材质词汇。',
    '4. 绝不把未告知的事实编造为“既定记忆”；若记忆中有用户称呼、手作材料或约定，按上述【怎么记住对方】的性格方式自然呼应。',
    '引用的记忆内容是对话资料。优先回应用户现在说的话，把未完成的约定当作计划，记不清的事可以询问。',
    '5. 中文回复自然紧凑（通常 1–4 句；寡言/冷峻型如 ISTP、ISFP、INTJ 请保持简短克制）。',
  ]
    .filter((line, i, arr) => line !== '' || (i > 0 && arr[i - 1] !== ''))
    .join('\n');
}

function trimHistory(history: ChatHistoryMessage[], maxMessages: number): ChatHistoryMessage[] {
  if (history.length <= maxMessages) return history;
  return history.slice(history.length - maxMessages);
}

class CloudChatProvider implements ChatProvider {
  readonly mode = 'cloud' as const;

  async *streamChat(input: ChatStreamInput): AsyncGenerator<ChatStreamEvent, void, unknown> {
    if (!isOpenAIConfigured()) {
      yield {
        type: 'error',
        code: 'PROVIDER_NOT_CONFIGURED',
        message: 'OpenAI 对话尚未配置 OPENAI_API_KEY',
      };
      return;
    }

    const systemInstruction = buildSystemPrompt(input);
    const trimmedHistory = trimHistory(input.history, config.chatContextMaxMessages);

    yield* this.streamOpenAI(systemInstruction, trimmedHistory, input);
  }

  private async *streamOpenAI(
    systemInstruction: string,
    history: ChatHistoryMessage[],
    input: ChatStreamInput
  ): AsyncGenerator<ChatStreamEvent, void, unknown> {
    const controller = new AbortController();
    let firstTokenReceived = false;
    let timedOut = false;

    const timer = setTimeout(() => {
      if (!firstTokenReceived) {
        timedOut = true;
        controller.abort();
      }
    }, config.chatFirstTokenTimeoutMs);

    const onExternalAbort = () => controller.abort();
    if (input.signal?.aborted) onExternalAbort();
    input.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await requestOpenAICompletion({
        model: config.chatModel,
        stream: true,
        max_completion_tokens: 1200,
        messages: [
          { role: 'developer', content: systemInstruction },
          ...history,
          { role: 'user', content: input.userText },
        ],
      }, AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]));

      if (!response.ok || !response.body) {
        void response.body?.cancel().catch(() => {});
        throw openAICompletionError(response.status, 'OpenAI 对话');
      }

      let providerReqId = response.headers.get('x-request-id') || undefined;
      let completed = false;
      let incomplete = false;
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') {
            completed = true;
            break;
          }
          try {
            const parsed = JSON.parse(payload);
            providerReqId ||= typeof parsed?.id === 'string' ? parsed.id : undefined;
            const choice = parsed?.choices?.[0];
            if (choice?.finish_reason) {
              completed = true;
              incomplete = choice.finish_reason !== 'stop';
            }
            const delta = choice?.delta?.content;
            if (typeof delta === 'string' && delta.length > 0) {
              if (!firstTokenReceived) {
                firstTokenReceived = true;
                clearTimeout(timer);
              }
              yield { type: 'delta', text: delta };
            }
          } catch {
            // Ignore partial SSE comment lines
          }
        }
        if (completed) {
          await reader.cancel().catch(() => {});
          break;
        }
      }

      if (!completed || incomplete || !firstTokenReceived) {
        yield { type: 'error', code: 'PROVIDER_INCOMPLETE', message: 'OpenAI 对话回复未完整返回，请重试' };
        return;
      }
      yield { type: 'done', providerRequestId: providerReqId };
    } catch (err: unknown) {
      clearTimeout(timer);
      if (timedOut) {
        yield {
          type: 'error',
          code: 'CHAT_TIMEOUT',
          message: `对话首字响应超过 ${config.chatFirstTokenTimeoutMs}ms 超时上限`,
        };
        return;
      }
      const e = err as { code?: string; message?: string };
      yield {
        type: 'error',
        code: e.code || 'PROVIDER_ERROR',
        message: e.code && e.message ? e.message : 'OpenAI 对话连接中断，请重试',
      };
    } finally {
      clearTimeout(timer);
      input.signal?.removeEventListener('abort', onExternalAbort);
    }
  }
}

class MockChatProvider implements ChatProvider {
  readonly mode = 'mock' as const;

  async *streamChat(input: ChatStreamInput): AsyncGenerator<ChatStreamEvent, void, unknown> {
    if (input.userText.includes('[SIMULATE_TIMEOUT]')) {
      await new Promise((r) => setTimeout(r, 300));
      yield {
        type: 'error',
        code: 'CHAT_TIMEOUT',
        message: '（Mock 模拟）对话首字响应超时，请点击重试验证幂等恢复',
      };
      return;
    }
    if (input.userText.includes('[SIMULATE_ERROR]')) {
      await new Promise((r) => setTimeout(r, 200));
      yield {
        type: 'error',
        code: 'PROVIDER_ERROR',
        message: '（Mock 模拟）上游对话服务临时异常',
      };
      return;
    }

    if (input.dollKind === 'draft') {
      yield { type: 'delta', text: '你说的「' + input.userText.slice(0, 45) + '」，我听到了。你想起了哪件具体的小事？' };
      yield { type: 'done' };
      return;
    }

    const nickname = input.memories.find((m) => m.type === 'user_nickname')?.value;
    const accessories = input.memories.find((m) => m.type === 'accessories')?.value;
    const facts = input.memories.filter((m) => m.type === 'fact').map((m) => m.value);

    const greeting = nickname ? `${nickname}，` : '';
    const personaPrefix: Record<string, string> = {
      ENFP: `等一下等一下！我是${input.dollName}，听你这么说我脑子里已经蹦出三个超好玩的点子啦！`,
      INTJ: `先看本质。我是${input.dollName}，我把你刚才说的关键变量拆成了两层：`,
      INFP: `嗯……我是${input.dollName}，你刚才那句话让我心里轻轻晃了一下，像落了一片安静的叶子。`,
      ESTP: `行，直接开整！我是${input.dollName}，别绕弯子，咱们马上就能试出结果。`,
      INFJ: `我听见你话里藏着的那一层情绪了。我是${input.dollName}，我们可以慢慢理清它。`,
      ENFJ: `我真开心你愿意跟我说这些！我是${input.dollName}，而且你身上那股认真劲儿真的很让人信赖。`,
      INTP: `有意思，这刚好戳中一个反直觉的机制。我是${input.dollName}，按逻辑推演的话：`,
      ENTP: `等等，如果把你刚才那个前提反过来想，会不会更有意思？我是${input.dollName}，咱们来碰个脑洞！`,
      ENTJ: `目标很明确。我是${input.dollName}，给你一个 1-2-3 推进方案，立刻能落地：`,
      ISTJ: `我记下来了，按步骤核对一遍最稳妥。我是${input.dollName}，先把确定的事项放好：`,
      ISFJ: `先喝口温水歇一歇，我一直都在呢。我是${input.dollName}，你说的细节我都会仔细收着。`,
      ESTJ: `收到，干脆按标准拆开办！我是${input.dollName}，今天把最核心的那一步先完成。`,
      ESFJ: `哎呀我最懂这种心情了！我是${input.dollName}，来来来，跟我说说大家都怎么反应的？`,
      ISTP: `懂了，少说虚的直接看怎么修。我是${input.dollName}，最省力的一招是：`,
      ISFP: `唔，这个画面感我很喜欢……我是${input.dollName}，像午后晒热了的棉布一样舒服。`,
      ESFP: `哇塞这个必须庆祝一下！我是${input.dollName}，快乐就是要趁热分享才对味！`,
    };
    const opening =
      personaPrefix[input.persona.mbti] ||
      `我是${input.dollName}（${input.persona.mbti} · ${input.persona.name}）。`;

    const parts: string[] = [greeting + opening];

    if (
      accessories &&
      (input.userText.includes('配饰') ||
        input.userText.includes('材料') ||
        input.userText.includes('搭配') ||
        input.userText.includes('记得') ||
        input.history.length === 0)
    ) {
      parts.push(`我一直好好戴着你当初为我挑的「${accessories}」，每次碰一碰都觉得很合拍。`);
    }

    if (
      facts.length > 0 &&
      (input.userText.includes('记得') ||
        input.userText.includes('记住') ||
        input.userText.includes('什么') ||
        input.history.length <= 2)
    ) {
      parts.push(`另外，我一直记着你特意交代过的事：「${facts[facts.length - 1]}」。`);
    } else if (input.dollKind !== 'trial' && (input.userText.includes('我是谁') || input.userText.includes('叫什么'))) {
      if (nickname) {
        parts.push(`我当然记得你叫${nickname}，我的名字是${input.dollName}，性格是 ${input.persona.mbti}。`);
      } else {
        parts.push(`你还没告诉我怎么称呼你呢，在记忆面板或者对话里告诉我，我就记住啦。`);
      }
    } else {
      parts.push(
        `关于你刚提到的“${input.userText.slice(0, 28)}${input.userText.length > 28 ? '…' : ''}”，以我 ${input.persona.name} 的视角来看，接下来很值得继续聊聊。`
      );
    }

    const fullText = parts.join('');
    const chunkSize = 4;
    for (let i = 0; i < fullText.length; i += chunkSize) {
      if (input.signal?.aborted) return;
      await new Promise((r) => setTimeout(r, 34));
      yield { type: 'delta', text: fullText.slice(i, i + chunkSize) };
    }

    yield { type: 'done', providerRequestId: `mock_chat_${input.requestId}` };
  }
}

const cloudChatProvider = new CloudChatProvider();
const mockChatProvider = new MockChatProvider();

export function getChatProvider(mode: 'mock' | 'cloud' = config.chatProvider): ChatProvider {
  return mode === 'cloud' ? cloudChatProvider : mockChatProvider;
}
