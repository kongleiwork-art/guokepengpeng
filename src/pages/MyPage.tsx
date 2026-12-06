import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Heart, MessageCircle, Plus, Sprout } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { NutShellDiaryCheckIn } from '../components/NutShellDiaryCheckIn';
import { SafeImage } from '../components/SafeImage';
import { api } from '../lib/api';
import { haptic } from '../lib/haptics';
import type { DollCompanionship, DollSummary } from '../lib/types';

function CompanionRoom({ doll }: { doll: DollSummary }) {
  const [companionship, setCompanionship] = useState<DollCompanionship | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [petCount, setPetCount] = useState(0);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const controller = new AbortController();
    api.getDollCompanionship(doll.id, controller.signal).then(setCompanionship).catch(() => {
      if (!controller.signal.aborted) setError('暂时读不到陪伴记录，可以摸摸头再试。');
    });
    return () => controller.abort();
  }, [doll.id]);

  const petDoll = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      setCompanionship(await api.petDoll(doll.id));
      setPetCount(count => count + 1);
      haptic('success');
    } catch {
      setError('这次没能确认保存，可以再摸一次。');
    } finally {
      setSaving(false);
    }
  };

  const totalDays = companionship?.totalDays ?? 0;
  const nextMilestone = totalDays < 3 ? 3 : 7;
  const nextStage = totalDays < 3 ? '慢慢熟悉' : '默契伙伴';
  const stage = totalDays >= 7 ? '默契伙伴' : totalDays >= 3 ? '慢慢熟悉' : '初相识';
  const profilePath = `/d/${encodeURIComponent(doll.id)}`;
  const navigationState = { fromMyDollId: doll.id };

  return (
    <section aria-labelledby="my-doll-name" className="studio-card rounded-[18px] p-3.5 sm:p-5 grid gap-4 md:gap-7 md:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)]">
      <div className="relative h-[clamp(220px,61vw,360px)] md:h-full md:min-h-[340px] overflow-hidden rounded-[12px] border border-[#E5DCCD] bg-[#FFFCF6] p-3">
        <SafeImage key={doll.avatarUrl} src={doll.avatarUrl} alt={doll.name + ' 的娃娃形象'} className="h-full w-full object-contain" />
        {petCount > 0 && (
          <motion.div
            key={petCount}
            aria-hidden="true"
            initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.7 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="absolute top-3 right-3 flex size-10 items-center justify-center rounded-full bg-[#F4E1D9] text-[#A35048] shadow-sm"
          >
            <Heart className="size-5 fill-current" />
          </motion.div>
        )}
      </div>

      <div className="min-w-0 self-center px-0.5 pb-0.5 md:py-3 md:pr-2">
        <div className="space-y-2">
          <p className="text-xs font-medium text-[#52715F]">我的娃娃</p>
          <h1 id="my-doll-name" className="break-words font-editorial text-[clamp(1.55rem,5vw,2.35rem)] font-semibold leading-tight text-[#382A22]">
            {doll.name}
          </h1>
          <p className="text-sm text-[#6E5C50]">{doll.persona.mbti} · {doll.persona.name}</p>
          {doll.persona.tagline && <p className="text-sm leading-relaxed text-[#6E5C50]">{doll.persona.tagline}</p>}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link to={profilePath + '/chat'} state={navigationState} className="inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm font-semibold btn-capsule-primary">
            <MessageCircle className="size-4" aria-hidden="true" />
            和它聊聊
          </Link>
          <Link to={profilePath} state={navigationState} className="inline-flex min-h-11 items-center justify-center gap-1.5 px-4 text-sm font-medium btn-paper-soft">
            娃娃档案
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        <section aria-labelledby="doll-companionship-title" className="mt-4 space-y-3 rounded-[12px] border border-[#D9E2D3] bg-[#EFF3EA] p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="doll-companionship-title" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315544]">
              <Sprout className="size-4" aria-hidden="true" />
              陪伴成长
            </h2>
            {companionship && (
              <span className="text-xs tabular-nums text-[#416052]">已陪伴 {totalDays} 天 · {stage}</span>
            )}
          </div>
          {companionship && (
            <div className="space-y-1.5">
              <div role="progressbar" aria-label="陪伴成长进度" aria-valuenow={Math.min(totalDays, nextMilestone)} aria-valuemax={nextMilestone} className="h-1.5 overflow-hidden rounded-full bg-[#D6E1D2]">
                <div className="h-full rounded-full bg-[#52765D] transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${Math.min(totalDays / nextMilestone, 1) * 100}%` }} />
              </div>
              {totalDays < 7 && <p className="text-xs leading-relaxed text-[#416052]">再陪伴 {nextMilestone - totalDays} 天，就到「{nextStage}」。</p>}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              onClick={() => void petDoll()}
              disabled={saving || (!companionship && !error)}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-[#BCCDB9] bg-[#FFFCF6] px-3.5 text-sm font-semibold text-[#315544] enabled:hover:bg-white disabled:opacity-55"
            >
              <Heart className="size-4" aria-hidden="true" />
              {saving ? '正在记录…' : companionship?.visitedToday ? '再摸摸' : '摸摸头'}
            </button>
            {error ? <p role="alert" className="flex-1 min-w-32 text-xs leading-relaxed text-[#9E3D2E]">{error}</p> : (
              <p role="status" className="flex-1 min-w-32 text-xs leading-relaxed text-[#416052]">
                {companionship?.visitedToday ? '今天的陪伴已记下。' : '每天第一次摸摸头，记一天陪伴。'}
              </p>
            )}
          </div>
        </section>
      </div>
    </section>
  );
}

export function MyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [dolls, setDolls] = useState<DollSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reloading, setReloading] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.listDolls(controller.signal)
      .then(list => setDolls(list.filter(doll => doll.kind === 'personal')))
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(true);
      });
    return () => controller.abort();
  }, [reloading]);

  const selectedDoll = dolls?.find(doll => doll.id === searchParams.get('dollId')) ?? dolls?.[0];

  return (
    <div className="mx-auto max-w-[920px] space-y-4 px-3.5 py-3 sm:space-y-5 sm:px-8 sm:py-6">
      {dolls && dolls.length > 1 && (
        <section aria-label="切换我的娃娃" className="studio-card flex gap-2 overflow-x-auto rounded-[12px] p-2.5">
          {dolls.map(doll => (
            <button
              type="button"
              key={doll.id}
              aria-pressed={selectedDoll?.id === doll.id}
              onClick={() => {
                haptic('selection');
                setSearchParams({ dollId: doll.id }, { replace: true });
              }}
              className="inline-flex min-h-11 max-w-46 shrink-0 items-center gap-2 rounded-lg border border-[#E5DCCD] bg-[#FFFDF8] px-2 py-1.5 text-sm font-medium text-[#382A22] aria-pressed:border-[#7F9E85] aria-pressed:bg-[#E8EFE3]"
            >
              <img src={doll.avatarUrl} alt="" className="size-8 shrink-0 rounded-md bg-white object-contain p-0.5" loading="lazy" />
              <span className="truncate">{doll.name}</span>
            </button>
          ))}
        </section>
      )}

      {selectedDoll ? <CompanionRoom key={selectedDoll.id} doll={selectedDoll} /> : (
        <section className="studio-card rounded-[18px] px-5 py-9 text-center sm:py-12">
          <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-[#E8EFE3] text-[#52715F]">
            <Sprout className="size-7" aria-hidden="true" />
          </div>
          <h1 className="font-editorial text-2xl font-semibold text-[#382A22]">我的娃娃</h1>
          {loadError ? (
            <div className="mt-2 space-y-4">
              <p role="alert" className="text-sm text-[#6E5C50]">暂时没能读取你的娃娃。</p>
              <button
                type="button"
                onClick={() => {
                  setLoadError(false);
                  setReloading(count => count + 1);
                }}
                className="inline-flex min-h-11 items-center px-5 text-sm btn-capsule-primary"
              >
                重新加载
              </button>
            </div>
          ) : dolls ? (
            <>
              <p className="mt-2 text-sm leading-relaxed text-[#6E5C50]">定制并绑定一只娃娃，就能在这里和它聊天、每天陪陪它。</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Link to="/create" className="inline-flex min-h-11 items-center gap-1.5 px-4 text-sm font-medium btn-capsule-primary">
                  <Plus className="size-4" aria-hidden="true" />
                  定制我的娃娃
                </Link>
                <Link to="/works" className="inline-flex min-h-11 items-center px-4 text-sm font-medium btn-paper-soft">去展馆</Link>
              </div>
            </>
          ) : <p role="status" className="mt-3 text-sm text-[#6E5C50]">正在找你的娃娃…</p>}
        </section>
      )}

      {dolls && <NutShellDiaryCheckIn personalDollCount={dolls.length} />}
    </div>
  );
}
