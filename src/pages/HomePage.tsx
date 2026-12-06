import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, MessageCircle, Plus } from 'lucide-react';
import { api } from '../lib/api';
import type { CardSummary, DollSummary } from '../lib/types';
import { SafeImage } from '../components/SafeImage';
import { WatercolorCardGridSkeleton } from '../components/WatercolorLoader';
import { NutShellDiaryCheckIn } from '../components/NutShellDiaryCheckIn';
import {
  getCardTilt,
  GROUP_BADGE_STYLE,
  getMbtiGroup,
  ScrapbookPaperStack,
  ScrapbookPhotoDecor,
  WoodButtonIcon,
} from '../components/ScrapbookPrimitives';
import { haptic } from '../lib/haptics';

const EASE_STUDIO = [0.22, 1, 0.36, 1] as const;

export function HomePage() {
  const [dolls, setDolls] = useState<DollSummary[]>([]);
  const [cards, setCards] = useState<CardSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeShelf, setActiveShelf] = useState<'resident' | 'personal'>('resident');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await api.initSession();
        const [dollList, cardList] = await Promise.all([api.listDolls(), api.listCards()]);
        if (!active) return;
        setDolls(dollList);
        setCards(cardList);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : '加载展馆数据失败');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const demoDolls = dolls.filter((d) => d.kind === 'demo');
  const personalDolls = dolls.filter((d) => d.kind === 'personal');
  const unboundCards = cards.filter((c) => !c.boundDollId);
  const personalTotal = personalDolls.length + unboundCards.length;

  return (
    <div className="max-w-[1160px] mx-auto px-3.5 sm:px-8 py-4 sm:py-6 space-y-4 sm:space-y-5">
      {/* Compact 果壳日记 Daily Check-in Card pasted on Indigo Denim Canvas */}
      <NutShellDiaryCheckIn
        personalDollCount={personalDolls.length}
        draftCardCount={unboundCards.length}
      />

      {error && (
        <div className="p-3 rounded-[8px] border border-[#E5B8B0] bg-[#FDF2F0] text-xs text-[#9E3D2E]">
          {error}
        </div>
      )}

      {/* Cotton-Paper Segmented Switcher + Muted Sage Action */}
      <div className="flex items-center justify-between gap-2.5 pt-0.5">
        <div
          role="tablist"
          aria-label="展馆分类"
          className="ios-segmented grid grid-cols-2 flex-1 sm:flex-none sm:w-[296px]"
        >
          {(
            [
              { key: 'resident', label: `常驻系列 (${demoDolls.length || 4})` },
              { key: 'personal', label: `我的收藏 (${personalTotal})` },
            ] as const
          ).map((tab) => {
            const active = activeShelf === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  haptic('selection');
                  setActiveShelf(tab.key);
                }}
                className={`relative py-2 px-3 text-[12.5px] font-medium rounded-[6px] transition-colors whitespace-nowrap ${
                  active ? 'text-[#2D241C] font-semibold' : 'text-[#6A5A4C]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="home-shelf-thumb"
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
          className="inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 text-[12.5px] font-medium btn-denim-sage whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
          <span>定制角色</span>
        </Link>
      </div>

      {/* Focused Gallery View: Scrapbook Polaroid Cards */}
      {loading ? (
        <WatercolorCardGridSkeleton count={4} />
      ) : (
        <AnimatePresence mode="wait">
          {activeShelf === 'resident' ? (
            <motion.section
              key="shelf-resident"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              aria-label="常驻手作娃娃"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6"
            >
              {demoDolls.map((doll, idx) => {
                const groupKey = getMbtiGroup(doll.persona.mbti, doll.persona.mbtiGroup);
                const badgeClass = GROUP_BADGE_STYLE[groupKey] || GROUP_BADGE_STYLE.NF;

                return (
                  <motion.article
                    key={doll.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.3,
                      delay: idx * 0.04,
                      ease: EASE_STUDIO,
                    }}
                    style={{ '--card-tilt': getCardTilt(idx) } as CSSProperties}
                    className="group scrapbook-card-messy p-3.5 flex flex-col"
                  >
                    <ScrapbookPaperStack variant={idx} group={groupKey} />

                    <div className="relative z-10 flex flex-col justify-between gap-2.5 flex-1">
                      {/* Top Strip: NO.0x + MBTI Linen Badge + Wood Button */}
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-[#7D6C5F]">
                          NO.{String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[10.5px] font-mono font-semibold ${badgeClass}`}
                          >
                            {doll.persona.mbti}
                          </span>
                          <WoodButtonIcon />
                        </div>
                      </div>

                      {/* 1:1 Polaroid Photo Print */}
                      <Link
                        to={`/d/${doll.id}`}
                        onClick={() => haptic('selection')}
                        className="scrapbook-photo-print block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4B6B58]"
                      >
                        <ScrapbookPhotoDecor variant={idx} />
                        <div className="relative aspect-square w-full overflow-hidden bg-white">
                          <SafeImage
                            src={doll.avatarUrl}
                            alt={`${doll.name} — ${doll.persona.name}`}
                            className="w-full h-full object-contain p-1.5 transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                            fallbackTitle={doll.name}
                          />
                        </div>
                      </Link>

                      {/* Caption + Actions */}
                      <div className="px-0.5 flex-1 flex flex-col justify-between gap-2">
                        <Link
                          to={`/d/${doll.id}`}
                          onClick={() => haptic('selection')}
                          className="min-w-0 block focus-visible:outline-none space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <h3 className="font-editorial text-[16.5px] font-semibold text-[#382A22] truncate group-hover:text-[#3B5847] transition-colors">
                              {doll.name}
                            </h3>
                            <span className="scrapbook-stamp shrink-0">常驻典藏</span>
                          </div>
                          <p className="text-[11px] text-[#6B5A4C] line-clamp-2 leading-relaxed min-h-[2.15rem]">
                            {doll.persona.name}
                            {doll.persona.materialHint ? ` · ${doll.persona.materialHint}` : ''}
                          </p>
                        </Link>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#D8CCB7]">
                          <Link
                            to={`/d/${doll.id}/chat`}
                            onClick={() => haptic('light')}
                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#3B5847] hover:text-[#253D30] transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.9} />
                            <span>轻聊几句</span>
                          </Link>
                          <Link
                            to={`/d/${doll.id}`}
                            onClick={() => haptic('selection')}
                            className="inline-flex items-center gap-0.5 text-[11px] text-[#7D6C5F] hover:text-[#382A22] transition-colors whitespace-nowrap"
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
            </motion.section>
          ) : (
            <motion.section
              key="shelf-personal"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.22, ease: EASE_STUDIO }}
              aria-label="我的专属收藏"
            >
              {personalTotal === 0 ? (
                <div className="studio-card rounded-[10px] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
                  <div className="space-y-1.5 max-w-lg">
                    <div className="font-atelier-num italic text-[13px] text-[#4B6B58]">
                      Personal Edition · Atelier Bench
                    </div>
                    <h2 className="font-editorial text-lg sm:text-xl font-semibold text-[#382A22]">
                      还没有定制过专属果壳娃娃
                    </h2>
                    <p className="text-xs sm:text-sm text-[#6E5C50] leading-relaxed">
                      上传参考照片并选定 MBTI 人格与手作配饰，生成专属果壳角色并绑定固定链接，随时续聊你们的共同记忆。
                    </p>
                  </div>
                  <Link
                    to="/create"
                    onClick={() => haptic('medium')}
                    className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 text-sm font-medium btn-capsule-primary whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.2} />
                    <span>去定制一只</span>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
                  {personalDolls.map((doll, idx) => {
                    const groupKey = getMbtiGroup(doll.persona.mbti, doll.persona.mbtiGroup);
                    const badgeClass = GROUP_BADGE_STYLE[groupKey] || GROUP_BADGE_STYLE.NF;

                    return (
                      <motion.article
                        key={doll.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.26, delay: idx * 0.035, ease: EASE_STUDIO }}
                        style={{ '--card-tilt': getCardTilt(idx) } as CSSProperties}
                        className="group scrapbook-card-messy p-3.5 flex flex-col"
                      >
                        <ScrapbookPaperStack variant={idx + 1} group={groupKey} />

                        <div className="relative z-10 flex flex-col justify-between gap-2.5 flex-1">
                          <div className="flex items-center justify-between gap-2 px-0.5">
                            <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-[#7D6C5F]">
                              NO.{String(idx + 1).padStart(2, '0')}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[10.5px] font-mono font-semibold ${badgeClass}`}
                              >
                                {doll.persona.mbti}
                              </span>
                              <WoodButtonIcon />
                            </div>
                          </div>

                          <Link
                            to={`/d/${doll.id}`}
                            onClick={() => haptic('selection')}
                            className="scrapbook-photo-print block"
                          >
                            <ScrapbookPhotoDecor variant={idx + 1} />
                            <div className="relative aspect-square w-full overflow-hidden bg-[#F3ECE0]">
                              <SafeImage
                                src={doll.avatarUrl}
                                alt={doll.name}
                                className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                                fallbackTitle={doll.name}
                              />
                            </div>
                          </Link>

                          <div className="px-0.5 flex-1 flex flex-col justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-1.5">
                                <h3 className="font-editorial text-[16px] font-semibold text-[#382A22] truncate">
                                  {doll.name}
                                </h3>
                                <span className="scrapbook-stamp shrink-0">专属收藏</span>
                              </div>
                              <div className="text-[11px] text-[#6B5A4C] truncate">
                                {doll.persona.name}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-dashed border-[#D8CCB7]">
                              <Link
                                to={`/d/${doll.id}/chat`}
                                onClick={() => haptic('light')}
                                className="inline-flex items-center justify-center px-3 py-1 text-[11.5px] font-medium btn-ink-tinted whitespace-nowrap"
                              >
                                聊一聊
                              </Link>
                              <Link
                                to={`/d/${doll.id}`}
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

                  {unboundCards.map((card, idx) => {
                    const latest = card.versions[card.versions.length - 1];
                    const isBusy = latest && (latest.status === 'queued' || latest.status === 'running');
                    const groupKey = getMbtiGroup(card.personaMbti);
                    const badgeClass = GROUP_BADGE_STYLE[groupKey] || GROUP_BADGE_STYLE.NF;

                    return (
                      <motion.div
                        key={card.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.26, delay: idx * 0.035, ease: EASE_STUDIO }}
                      >
                        <Link
                          to={isBusy ? `/create/processing?cardId=${card.id}` : `/card/${card.id}`}
                          onClick={() => haptic('selection')}
                          style={{ '--card-tilt': getCardTilt(idx + personalDolls.length) } as CSSProperties}
                          className="group scrapbook-card-messy p-3.5 flex flex-col h-full"
                        >
                          <ScrapbookPaperStack variant={idx + 2} group={groupKey} />

                          <div className="relative z-10 flex flex-col justify-between gap-2.5 flex-1">
                            <div className="flex items-center justify-between gap-2 px-0.5">
                              <span className="font-mono text-[11px] font-medium text-[#7D6C5F]">
                                Draft · {card.versions.length}V
                              </span>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[10.5px] font-mono font-semibold ${badgeClass}`}
                                >
                                  {card.personaMbti}
                                </span>
                                <WoodButtonIcon />
                              </div>
                            </div>

                            <div className="scrapbook-photo-print">
                              <ScrapbookPhotoDecor variant={idx + 2} />
                              <div className="relative aspect-square w-full overflow-hidden bg-[#F3ECE0]">
                                <SafeImage
                                  src={latest?.resultUrl}
                                  alt={`未绑定创作 ${card.personaName}`}
                                  className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                                  fallbackTitle={isBusy ? '绘制中' : '待绑定'}
                                />
                              </div>
                            </div>

                            <div className="px-0.5 flex items-center justify-between gap-2 pt-1.5 border-t border-dashed border-[#D8CCB7]">
                              <div className="min-w-0">
                                <h3 className="font-editorial text-[15px] font-semibold text-[#382A22] truncate">
                                  {card.userNickname} · {card.personaName}
                                </h3>
                                <div className="text-[11px] text-[#3B5847] font-medium mt-0.5">
                                  {isBusy ? '查看绘制进度' : '前往绑定激活'}
                                </div>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[#3B5847] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
                            </div>
                          </div>
                        </Link>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
