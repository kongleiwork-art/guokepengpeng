import { createHash } from 'node:crypto';
import { db } from './db.ts';

const DAY_MS = 86_400_000;
const RESUME_DAYS = 7;
const dayFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
});
const words = new Intl.Segmenter('zh', { granularity: 'word' });
const COMMON_WORDS = new Set([
  '我们', '你们', '自己', '可以', '可能', '喜欢', '今天', '明天', '刚才', '以前',
  '上次', '之前', '记得', '什么', '事情', '现在', '时候', '想要', '一起', '我想',
]);

export interface MemoryDetails {
  topic?: string;
  excerpt?: string;
  dueOn?: string;
}

export interface MemoryRow {
  id: string;
  type: string;
  value: string;
  source: string;
  created_at: string;
  updated_at: string | null;
  state: 'active' | 'archived' | 'deleted';
  source_message_id: string | null;
  details: string | null;
  fingerprint: string | null;
}

export function workshopDay(date = new Date()): string {
  return dayFormat.format(date);
}

export function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function readMemoryDetails(memory: MemoryRow): MemoryDetails {
  if (!memory.details) return {};
  try {
    return JSON.parse(memory.details) ?? {};
  } catch {
    return {};
  }
}

function normalize(text: string): string {
  return text.normalize('NFKC').toLowerCase().trim();
}

export function memoryFingerprint(type: string, value: string): string {
  const compact = normalize(value).replace(/[\p{P}\s]+/gu, '');
  return createHash('sha256').update(type + '\0' + compact).digest('hex');
}

export async function listDollMemories(sessionId: string, dollId: string): Promise<MemoryRow[]> {
  return await db.prepare(`
    SELECT id, type, value, source, created_at, updated_at, state, source_message_id, details, fingerprint
    FROM memories WHERE session_id = ? AND doll_id = ?
    ORDER BY created_at ASC, rowid ASC
  `).all(sessionId, dollId) as MemoryRow[];
}

export async function getDollMemory(sessionId: string, dollId: string, memoryId: string): Promise<MemoryRow | undefined> {
  return await db.prepare(`
    SELECT * FROM memories WHERE id = ? AND session_id = ? AND doll_id = ? AND state <> 'deleted'
  `).get(memoryId, sessionId, dollId) as MemoryRow | undefined;
}

export function memoryIsCurrent(memory: MemoryRow, today = workshopDay()): boolean {
  const dueOn = readMemoryDetails(memory).dueOn;
  return memory.state === 'active' && (!dueOn || dueOn >= today);
}

export function formatDollMemory(memory: MemoryRow, today = workshopDay()) {
  const { excerpt, dueOn } = readMemoryDetails(memory);
  return {
    id: memory.id,
    type: memory.type,
    value: memory.value,
    source: memory.source,
    createdAt: memory.created_at,
    ...(memory.updated_at ? { updatedAt: memory.updated_at } : {}),
    ...(!memoryIsCurrent(memory, today) ? { status: 'history' as const } : {}),
    ...(dueOn ? { dueOn } : {}),
    ...(excerpt && memory.source_message_id ? {
      evidence: { messageId: memory.source_message_id, excerpt },
    } : {}),
  };
}

function newestMemoryFirst(a: MemoryRow, b: MemoryRow): number {
  return (b.updated_at ?? b.created_at).localeCompare(a.updated_at ?? a.created_at) ||
    b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);
}

export function selectRelevantMemories(memories: MemoryRow[], message: string, limit = 3): MemoryRow[] {
  const today = workshopDay();
  const active = memories.filter(memory => memoryIsCurrent(memory, today)).sort(newestMemoryFirst);
  const nickname = active.find(memory => memory.type === 'user_nickname');
  const normalized = normalize(message);
  const terms = [...new Set(Array.from(words.segment(normalized))
    .filter(word => word.isWordLike && word.segment.length > 1 && !COMMON_WORDS.has(word.segment))
    .map(word => word.segment))];
  const matches = active.filter(memory => memory.type !== 'user_nickname').map(memory => {
    const topic = normalize(readMemoryDetails(memory).topic ?? '');
    const value = normalize(memory.value);
    const score = terms.reduce((total, term) => total + (value.includes(term) || topic.includes(term) ? Math.min(term.length, 5) : 0), 0);
    return { memory, score: score + (topic.length > 1 && normalized.includes(topic) ? 5 : 0) };
  });
  const genericRecall = /(?:上次|之前|以前)(?:我们|我|你)?(?:说|聊|约|提)(?:过|到|了)?(?:了)?(?:什么|哪儿|哪里|哪件事)|还记得(?:我|我们)?(?:说过|聊过|约过)什么/u.test(message);
  const preferenceRecall = /我(?:最)?喜欢什么|我的(?:偏好|喜好)是什么|我(?:常|最)用什么/u.test(message);
  const related = matches.filter(match => match.score > 0).sort((a, b) => b.score - a.score);
  let chosen = related.map(match => match.memory);
  if (chosen.length === 0 && (genericRecall || preferenceRecall)) {
    const types = preferenceRecall ? ['preference', 'fact'] : ['agreement', 'preference', 'fact'];
    chosen = active.filter(memory => types.includes(memory.type));
  }
  return [...(nickname ? [nickname] : []), ...chosen.slice(0, limit)];
}

export function findCompanionContinuation(memories: MemoryRow[], now = new Date()) {
  const today = workshopDay(now);
  const latest = memories.filter(memory => {
    if (memory.type !== 'agreement' || !memoryIsCurrent(memory, today)) return false;
    const { dueOn } = readMemoryDetails(memory);
    const recent = Date.parse(memory.updated_at ?? memory.created_at) >= now.getTime() - RESUME_DAYS * DAY_MS;
    return Boolean(dueOn || recent);
  }).sort(newestMemoryFirst)[0];
  if (!latest) return undefined;
  return { memoryId: latest.id, text: latest.value };
}
