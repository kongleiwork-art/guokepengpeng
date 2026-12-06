import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Heart,
  MessageCircle,
  Plus,
  Sprout,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { NutShellAlbum } from '../components/NutShellAlbum';
import { NutShellDiaryCheckIn } from '../components/NutShellDiaryCheckIn';
import { SafeImage } from '../components/SafeImage';
import { WatercolorWorksSkeleton } from '../components/WatercolorLoader';
import {
  getCardTilt,
  getMbtiGroup,
  GROUP_BADGE_STYLE,
  ScrapbookPaperStack,
  ScrapbookPhotoDecor,
  WoodButtonIcon,
} from '../components/ScrapbookPrimitives';
import { api } from '../lib/api';
import { haptic } from '../lib/haptics';
import type { CardSummary, DollCompanionship, DollSummary, OutputJob } from '../lib/types';

type MeTab = 'companion' | 'album' | 'records' | 'jobs';

const JOB_STATUS_TEXT: Record<string, string> = {
  queued: '排队中',
  running: '模拟执行中',
  succeeded: '模拟完成',
  failed: '执行失败',
};

const EASE_STUDIO = [0.22, 1, 0.36, 1] as const;

function parseMeTab(raw: string | null): MeTab {
  if (raw === 'album' || raw === 'records' || raw === 'jobs') return raw;
  return 'companion';
}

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
      setPetCount((count) => count + 1);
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
    <section
      aria-labelledby="my-doll-name"
      className="studio-card rounded-[18px] p-3.5 sm:p-5 grid gap-4 md:gap-7 md:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)]"
    >
      <div className="relative h-[clamp(220px,61vw,360px)] md:h-full md:min-h-[340px] overflow-hidden rounded-[12px] border border-[#E5DCCD] bg-[#FFFCF6] p-3">
        <SafeImage
          key={doll.avatarUrl}
          src={doll.avatarUrl}
          alt={doll.name + ' 的娃娃形象'}
          className="h-full w-full object-contain"
        />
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
          <h1
            id="my-doll-name"
            className="break-words font-editorial text-[clamp(1.55rem,5vw,2.35rem)] font-semibold leading-tight text-[#382A22]"
          >
            {doll.name}
          </h1>
          <p className="text-sm text-[#6E5C50]">
            {doll.persona.mbti} · {doll.persona.name}
          </p>
          {doll.persona.tagline && (
            <p className="text-sm leading-relaxed text-[#6E5C50]">{doll.persona.tagline}</p>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Link
            to={profilePath + '/chat'}
            state={navigationState}
            className="inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm font-semibold btn-capsule-primary"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            和它聊聊
          </Link>
          <Link
            to={profilePath}
            state={navigationState}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 px-4 text-sm font-medium btn-paper-soft"
          >
            娃娃档案
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {companionship?.continuation && (
          <section aria-label="上次的约定" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E3DACA] bg-[#FFFCF6] px-3.5 py-2.5">
            <div className="min-w-0 flex-1">
              <h2 className="text-xs font-semibold text-[#52715F]">上次的约定</h2>
              <p className="mt-1 line-clamp-2 break-words text-sm text-[#382A22]">{companionship.continuation.text}</p>
            </div>
            <Link
              to={profilePath + '/chat'}
              state={{ ...navigationState, resumeMemoryId: companionship.continuation.memoryId }}
              className="inline-flex min-h-11 items-center gap-1.5 px-3 text-sm font-medium btn-paper-soft"
            >
              接着聊
              <ChevronRight className="size-4" aria-hidden="true" />
            </Link>
          </section>
        )}

        <section
          aria-labelledby="doll-companionship-title"
          className="mt-4 space-y-3 rounded-[12px] border border-[#D9E2D3] bg-[#EFF3EA] p-3.5 sm:p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="doll-companionship-title"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#315544]"
            >
              <Sprout className="size-4" aria-hidden="true" />
              陪伴成长
            </h2>
            {companionship && (
              <span className="text-xs tabular-nums text-[#416052]">
                已陪伴 {totalDays} 天 · {stage}
              </span>
            )}
          </div>
          {companionship && (
            <div className="space-y-1.5">
              <div
                role="progressbar"
                aria-label="陪伴成长进度"
                aria-valuenow={Math.min(totalDays, nextMilestone)}
                aria-valuemax={nextMilestone}
                className="h-1.5 overflow-hidden rounded-full bg-[#D6E1D2]"
              >
                <div
                  className="h-full rounded-full bg-[#52765D] transition-[width] duration-300 motion-reduce:transition-none"
                  style={{ width: `${Math.min(totalDays / nextMilestone, 1) * 100}%` }}
                />
              </div>
              {totalDays < 7 && (
                <p className="text-xs leading-relaxed text-[#416052]">
                  再陪伴 {nextMilestone - totalDays} 天，就到「{nextStage}」。
                </p>
              )}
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
            {error ? (
              <p role="alert" className="flex-1 min-w-32 text-xs leading-relaxed text-[#9E3D2E]">
                {error}
              </p>
            ) : (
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
  const [demoDolls, setDemoDolls] = useState<DollSummary[]>([]);
  const [cards, setCards] = useState<CardSummary[]>([]);
  const [jobs, setJobs] = useState<OutputJob[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [reloading, setReloading] = useState(0);

  const activeTab = parseMeTab(searchParams.get('tab'));

  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      try {
        await api.initSession();
        const [dList, cList, jList] = await Promise.all([
          api.listDolls(controller.signal),
          api.listCards(),
          api.listPlotJobs(),
        ]);
        if (controller.signal.aborted) return;
        setDolls(dList.filter((doll) => doll.kind === 'personal'));
        setDemoDolls(dList.filter((doll) => doll.kind === 'demo'));
        setCards(cList);
        setJobs(jList);
      } catch {
        if (!controller.signal.aborted) setLoadError(true);
      }
    })();
    return () => controller.abort();
  }, [reloading]);

  const personalDolls = dolls ?? [];
  const selectedDoll =
    personalDolls.find((doll) => doll.id === searchParams.get('dollId')) ?? personalDolls[0];

  const handleDollRenamed = (dollId: string, newName: string) => {
    setDolls((prev) =>
      prev ? prev.map((d) => (d.id === dollId ? { ...d, name: newName } : d)) : prev
    );
  };

  const switchTab = (tab: MeTab) => {
    if (tab === activeTab) return;
    haptic('selection');
    const next = new URLSearchParams(searchParams);
    if (tab === 'companion') next.delete('tab');
    else next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const draftCardCount = useMemo(
    () => cards.filter((c) => !c.boundDollId).length,
    [cards]
  );

  const personalAlbumCount = useMemo(() => {
    const dollIds = new Set(personalDolls.map((d) => d.id));
    const covered = new Set<string>();
    let total = 0;
    for (const c of cards) {
      const hasSucceeded = c.versions.some((v) => v.status === 'succeeded' && v.resultUrl);
      if (hasSucceeded) {
        total += 1;
        if (c.boundDollId && dollIds.has(c.boundDollId)) covered.add(c.boundDollId);
      }
    }
    for (const d of personalDolls) {
      if (!covered.has(d.id)) total += 1;
    }
    return total;
  }, [personalDolls, cards]);

  const tabs: { key: MeTab; label: string }[] = [
    { key: 'companion', label: `陪伴屋${personalDolls.length ? ` (${personalDolls.length})` : ''}` },
    { key: 'album', label: `我的相册 (${personalAlbumCount})` },
    { key: 'records', label: `定制记录 (${personalDolls.length + cards.length})` },
    { key: 'jobs', label: `出图任务 (${jobs.length})` },
  ];

  return (
    <div className="max-w-[1160px] mx-auto px-3.5 sm:px-8 py-3 sm:py-6 space-y-4 sm:space-y-5">
      {/* Single unified 果壳日记 check-in card */}
      <NutShellDiaryCheckIn personalDollCount={personalDolls.length} draftCardCount={draftCardCount} />

      {/* Personal Sub-Tabs + New Doll CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4">
        <div
          role="tablist"
          aria-label="我的空间分类"
          className="ios-segmented grid grid-cols-4 flex-1 sm:max-w-[520px]"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(tab.key)}
                className={`relative py-2 px-1.5 text-[11.5px] sm:text-[12px] font-medium rounded-[10px] transition-colors whitespace-nowrap ${
                  active ? 'text-[#382A22]' : 'text-[#7D6C5F]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="me-tab-thumb"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 ios-segmented-thumb"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <Link
          to="/create"
          onClick={() => haptic('medium')}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium btn-denim-sage whitespace-nowrap shrink-0 self-end sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
          <span>定制新角色</span>
        </Link>
      </div>

      {!dolls && !loadError ? (
        <WatercolorWorksSkeleton />
      ) : (
        <AnimatePresence mode="wait">
          {activeTab === 'companion' && (
            <motion.div
              key="tab-companion"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_STUDIO }}
              className="space-y-4"
            >
              {personalDolls.length > 1 && (
                <section
                  aria-label="切换我的娃娃"
                  className="studio-card flex gap-2 overflow-x-auto rounded-[12px] p-2.5"
                >
                  {personalDolls.map((doll) => (
                    <button
                      type="button"
                      key={doll.id}
                      aria-pressed={selectedDoll?.id === doll.id}
                      onClick={() => {
                        haptic('selection');
                        const next = new URLSearchParams(searchParams);
                        next.set('dollId', doll.id);
                        setSearchParams(next, { replace: true });
                      }}
                      className="inline-flex min-h-11 max-w-46 shrink-0 items-center gap-2 rounded-lg border border-[#E5DCCD] bg-[#FFFDF8] px-2 py-1.5 text-sm font-medium text-[#382A22] aria-pressed:border-[#7F9E85] aria-pressed:bg-[#E8EFE3]"
                    >
                      <img
                        src={doll.avatarUrl}
                        alt=""
                        className="size-8 shrink-0 rounded-md bg-white object-contain p-0.5"
                        loading="lazy"
                      />
                      <span className="truncate">{doll.name}</span>
                    </button>
                  ))}
                </section>
              )}

              {selectedDoll ? (
                <CompanionRoom key={selectedDoll.id} doll={selectedDoll} />
              ) : (
                <section className="studio-card rounded-[18px] px-5 py-9 text-center sm:py-12">
                  <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-[#E8EFE3] text-[#52715F]">
                    <Sprout className="size-7" aria-hidden="true" />
                  </div>
                  <h1 className="font-editorial text-2xl font-semibold text-[#382A22]">我的娃娃</h1>
                  {loadError ? (
                    <div className="mt-2 space-y-4">
                      <p role="alert" className="text-sm text-[#6E5C50]">
                        暂时没能读取你的娃娃。
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setLoadError(false);
                          setReloading((count) => count + 1);
                        }}
                        className="inline-flex min-h-11 items-center px-5 text-sm btn-capsule-primary"
                      >
                        重新加载
                      </button>
                    </div>
                  ) : (
                    <>
                      <p className="mt-2 text-sm leading-relaxed text-[#6E5C50]">
                        定制并绑定一只娃娃，就能在这里和它聊天、每天陪陪它。
                      </p>
                      <div className="mt-5 flex flex-wrap justify-center gap-2">
                        <Link
                          to="/create"
                          className="inline-flex min-h-11 items-center gap-1.5 px-4 text-sm font-medium btn-capsule-primary"
                        >
                          <Plus className="size-4" aria-hidden="true" />
                          定制我的娃娃
                        </Link>
                        <Link
                          to="/plaza?tab=resident"
                          className="inline-flex min-h-11 items-center px-4 text-sm font-medium btn-paper-soft"
                        >
                          先去图鉴试聊示例娃
                        </Link>
                      </div>
                    </>
                  )}
                </section>
              )}
            </motion.div>
          )}

          {activeTab === 'album' && (
            <motion.div
              key="tab-album"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_STUDIO }}
            >
              <NutShellAlbum
                personalDolls={personalDolls}
                demoDolls={demoDolls}
                cards={cards}
                onDollRenamed={handleDollRenamed}
                includeResident={false}
              />
            </motion.div>
          )}

          {activeTab === 'records' && (
            <motion.section
              key="tab-records"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_STUDIO }}
              className="space-y-6"
            >
              {/* Personal Dolls Section */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-editorial text-base font-semibold text-[#F8F4EC]">
                    已绑定的个人娃娃 ({personalDolls.length})
                  </h2>
                </div>

                {personalDolls.length === 0 ? (
                  <div className="studio-card rounded-[10px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h3 className="font-editorial text-base font-semibold text-[#382A22]">
                        尚未绑定个人娃娃
                      </h3>
                      <p className="text-xs text-[#6E5C50]">
                        前往定制台上传照片即可制作你的第一只专属果壳角色。
                      </p>
                    </div>
                    <Link
                      to="/create"
                      onClick={() => haptic('medium')}
                      className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-medium btn-capsule-primary whitespace-nowrap shrink-0"
                    >
                      去定制角色
                    </Link>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
                    {personalDolls.map((d, index) => {
                      const groupKey = getMbtiGroup(d.persona.mbti, d.persona.mbtiGroup);
                      const badgeClass = GROUP_BADGE_STYLE[groupKey] || GROUP_BADGE_STYLE.NF;
                      return (
                        <motion.article
                          key={d.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.26, delay: index * 0.035, ease: EASE_STUDIO }}
                          style={{ '--card-tilt': getCardTilt(index) } as CSSProperties}
                          className="group scrapbook-card-messy p-3.5 flex flex-col"
                        >
                          <ScrapbookPaperStack variant={index} group={groupKey} />

                          <div className="relative z-10 flex flex-col justify-between gap-2.5 flex-1">
                            <div className="flex items-center justify-between gap-2 px-0.5">
                              <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-[#7D6C5F]">
                                NO.{String(index + 1).padStart(2, '0')}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[10.5px] font-mono font-semibold ${badgeClass}`}
                                >
                                  {d.persona.mbti}
                                </span>
                                <WoodButtonIcon />
                              </div>
                            </div>

                            <Link
                              to={`/d/${d.id}`}
                              onClick={() => haptic('selection')}
                              className="scrapbook-photo-print block"
                            >
                              <ScrapbookPhotoDecor variant={index} />
                              <div className="relative aspect-square w-full overflow-hidden bg-white">
                                <SafeImage
                                  src={d.avatarUrl}
                                  alt={d.name}
                                  className="w-full h-full object-contain p-1.5 transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                                />
                              </div>
                            </Link>

                            <div className="px-0.5 flex-1 flex flex-col justify-between gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="font-editorial text-[16px] font-semibold text-[#382A22] truncate">
                                  {d.name}
                                </h3>
                                <span className="scrapbook-stamp shrink-0">专属收藏</span>
                              </div>
                              <div className="text-[11px] text-[#6B5A4C] truncate">
                                {d.persona.name}
                              </div>
                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#D8CCB7]">
                                <Link
                                  to={`/d/${d.id}/chat`}
                                  onClick={() => haptic('light')}
                                  className="inline-flex items-center justify-center px-3 py-1 text-[11.5px] font-medium btn-ink-tinted whitespace-nowrap"
                                >
                                  聊一聊
                                </Link>
                                <Link
                                  to={`/d/${d.id}`}
                                  onClick={() => haptic('selection')}
                                  className="inline-flex items-center gap-0.5 text-[11.5px] font-medium btn-icon-ghost whitespace-nowrap"
                                >
                                  <span>档案</span>
                                  <ChevronRight className="w-3.5 h-3.5" />
                                </Link>
                              </div>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cards History Section */}
              <div className="space-y-3">
                <h2 className="font-editorial text-base font-semibold text-[#F8F4EC]">
                  定制卡片记录 ({cards.length})
                </h2>

                {cards.length === 0 ? (
                  <div className="studio-card rounded-[10px] p-6 text-xs text-[#6B5A4C]">
                    暂无定制卡片记录。
                  </div>
                ) : (
                  <div className="studio-card rounded-[10px] divide-y divide-[#DFD4C2] overflow-hidden">
                    {cards.map((c) => {
                      const latest = c.versions[c.versions.length - 1];
                      const isBusy =
                        latest && (latest.status === 'queued' || latest.status === 'running');
                      return (
                        <Link
                          key={c.id}
                          to={isBusy ? `/create/processing?cardId=${c.id}` : `/card/${c.id}`}
                          onClick={() => haptic('selection')}
                          className="p-3.5 sm:p-4 flex items-center justify-between gap-3 transition-colors hover:bg-[#FAF7F2]/70"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-14 rounded-xl overflow-hidden border border-[#EAE2D6] bg-white p-1 shrink-0 flex items-center justify-center">
                              <SafeImage
                                src={latest?.resultUrl}
                                alt={c.personaName}
                                className="w-full h-full object-contain"
                                fallbackTitle="生成中"
                              />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-[11px] text-[#9A887B] flex items-center gap-1.5">
                                <span className="font-mono font-semibold text-[#4A8276]">
                                  {c.personaMbti}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{c.boundDollId ? '已绑定锁定' : '未绑定'}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {c.generationAttempts}/{c.maxAttempts}次
                                </span>
                              </div>
                              <div className="text-sm font-semibold text-[#382A22] truncate">
                                给 {c.userNickname} 的{c.personaName}
                              </div>
                            </div>
                          </div>

                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4A8276] whitespace-nowrap shrink-0">
                            <span>{isBusy ? '进度' : '详情'}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.section>
          )}

          {activeTab === 'jobs' && (
            <motion.section
              key="tab-jobs"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: EASE_STUDIO }}
            >
              {jobs.length === 0 ? (
                <div className="studio-card rounded-[10px] p-6 text-xs text-[#6B5A4C]">
                  尚未提交过模拟出图任务。
                </div>
              ) : (
                <>
                  <div className="md:hidden studio-card rounded-[10px] divide-y divide-[#DFD4C2] overflow-hidden">
                    {jobs.map((j) => (
                      <div key={j.jobId} className="p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-medium text-[#382A22] truncate">
                            {j.jobId}
                          </span>
                          <span
                            className={`font-medium shrink-0 ${
                              j.status === 'succeeded'
                                ? 'text-[#4A8276]'
                                : j.status === 'failed'
                                ? 'text-[#B84A39]'
                                : 'text-[#B58233]'
                            }`}
                          >
                            {JOB_STATUS_TEXT[j.status] || j.status}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E5C50]">
                          <span>
                            纸张 <span className="font-mono text-[#382A22]">{j.paperSize}</span> ·{' '}
                            {j.mode}
                          </span>
                          <Link
                            to={`/card/${j.cardId}`}
                            className="font-mono font-medium text-[#4A8276] btn-icon-ghost"
                          >
                            {j.cardVersionId}
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="hidden md:block overflow-hidden studio-card rounded-[10px]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#DFD4C2] text-[#7D6C5F] bg-[#EFE7D7]/75">
                        <tr>
                          <th className="px-4 py-3 font-medium">任务 ID</th>
                          <th className="px-4 py-3 font-medium">锁定版本</th>
                          <th className="px-4 py-3 font-medium">纸张</th>
                          <th className="px-4 py-3 font-medium">模式 / 实体执行</th>
                          <th className="px-4 py-3 font-medium">状态</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0E9DF]">
                        {jobs.map((j) => (
                          <tr key={j.jobId}>
                            <td className="px-4 py-3 font-mono text-[#382A22]">{j.jobId}</td>
                            <td className="px-4 py-3 font-mono">
                              <Link
                                to={`/card/${j.cardId}`}
                                className="btn-icon-ghost text-[#4A8276]"
                              >
                                {j.cardVersionId}
                              </Link>
                            </td>
                            <td className="px-4 py-3 font-mono text-[#382A22]">{j.paperSize}</td>
                            <td className="px-4 py-3 text-[#6E5C50]">
                              {j.mode} · {j.physicalExecuted ? '实体已执行' : '未执行实体出图'}
                            </td>
                            <td
                              className={`px-4 py-3 font-medium ${
                                j.status === 'succeeded'
                                  ? 'text-[#4A8276]'
                                  : j.status === 'failed'
                                  ? 'text-[#B84A39]'
                                  : 'text-[#B58233]'
                              }`}
                            >
                              {JOB_STATUS_TEXT[j.status] || j.status}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
