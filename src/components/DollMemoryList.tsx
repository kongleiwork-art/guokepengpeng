import { useState } from 'react';
import { api } from '../lib/api';
import type { MemoryItem } from '../lib/types';

const MEMORY_LABELS: Record<string, string> = {
  user_nickname: '你的称呼',
  doll_name: '娃娃名称',
  persona: '选定人格',
  accessories: '手作配饰',
  fact: '明确记忆',
  preference: '长期偏好',
  agreement: '约定',
};

const dateFormat = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'medium' });

export function DollMemoryList({ dollId, memories, onUpdate, onDelete }: {
  dollId: string;
  memories: MemoryItem[];
  onUpdate: (memory: MemoryItem) => void;
  onDelete: (memoryId: string) => void;
}) {
  const [draft, setDraft] = useState<{ id: string; value: string; dueOn: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');

  const saveMemory = async (memory: MemoryItem) => {
    if (pending || draft?.id !== memory.id || !draft.value.trim()) return;
    setPending(true);
    setNotice('');
    try {
      const updated = await api.updateMemory(dollId, memory.id, draft.value.trim(),
        memory.type === 'agreement' ? draft.dueOn || null : undefined);
      onUpdate(updated);
      setDraft(null);
      setNotice('记忆已更新。');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '暂时没能保存记忆，可以再试一次。');
    } finally {
      setPending(false);
    }
  };

  const removeMemory = async (memoryId: string) => {
    if (pending) return;
    setPending(true);
    setNotice('');
    try {
      await api.deleteMemory(dollId, memoryId);
      onDelete(memoryId);
      setDraft(current => current?.id === memoryId ? null : current);
      setNotice('已移除这条记忆。');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '暂时没能删除记忆，可以再试一次。');
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      {notice && <p role="status" className="text-xs text-[#6E5C50]">{notice}</p>}
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {memories.map(memory => (
          <li key={memory.id} className="min-w-0 space-y-2 rounded-xl studio-inset p-3">
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className="text-xs font-semibold text-[#4A8276]">{MEMORY_LABELS[memory.type] ?? memory.type}</h3>
              {memory.status === 'history' && <span className="text-[11px] text-[#746254]">历史</span>}
            </div>

            {draft?.id === memory.id ? (
              <form className="space-y-2" onSubmit={event => {
                event.preventDefault();
                void saveMemory(memory);
              }}>
                <textarea
                  aria-label="编辑记忆内容"
                  value={draft.value}
                  onChange={event => setDraft({ ...draft, value: event.target.value })}
                  maxLength={300}
                  rows={2}
                  required
                  className="block w-full rounded-lg border border-[#D9CDBB] bg-[#FFFCF6] px-2.5 py-2 text-sm text-[#382A22]"
                />
                {memory.type === 'agreement' && (
                  <label className="flex flex-wrap items-center gap-2 text-xs text-[#6E5C50]">
                    约定日期
                    <input type="date" value={draft.dueOn} className="min-h-10 rounded-lg border border-[#D9CDBB] bg-[#FFFCF6] px-2"
                      onChange={event => setDraft({ ...draft, dueOn: event.target.value })} />
                  </label>
                )}
                <div className="flex gap-2">
                  <button type="submit" disabled={pending || !draft.value.trim()} className="min-h-11 px-3 text-xs btn-capsule-primary disabled:opacity-50">
                    保存记忆
                  </button>
                  <button type="button" disabled={pending} onClick={() => setDraft(null)} className="min-h-11 px-3 text-xs btn-paper-soft">
                    取消
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p className="break-words text-sm leading-relaxed text-[#382A22]">{memory.value}</p>
                {memory.dueOn && <p className="text-xs text-[#6E5C50]">约定日期 {memory.dueOn}</p>}
                {memory.evidence && (
                  <details className="text-xs leading-relaxed text-[#6E5C50]">
                    <summary className="cursor-pointer font-medium text-[#3B5847]">
                      查看原话 · {dateFormat.format(new Date(memory.createdAt))}
                    </summary>
                    <p className="mt-1 break-words">「{memory.evidence.excerpt}」</p>
                  </details>
                )}
                <div className="flex flex-wrap gap-2">
                  {memory.status !== 'history' && (
                    <button type="button" disabled={pending} onClick={() => {
                      setNotice('');
                      setDraft({ id: memory.id, value: memory.value, dueOn: memory.dueOn ?? '' });
                    }} className="min-h-11 px-3 text-xs font-medium btn-paper-soft">
                      编辑
                    </button>
                  )}
                  <button type="button" disabled={pending} onClick={() => void removeMemory(memory.id)}
                    className="min-h-11 px-3 text-xs font-medium text-[#963E32] hover:underline">
                    删除
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
