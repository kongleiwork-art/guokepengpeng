import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ClipboardList, MessageCircle, PenTool, RefreshCw, Sparkles, XCircle } from 'lucide-react';
import { MaterialPlanList } from '../components/MaterialPlanList';
import { PickupOrderCard } from '../components/PickupOrderCard';
import { SafeImage } from '../components/SafeImage';
import { api, ApiError, generateIdempotencyKey } from '../lib/api';
import { haptic } from '../lib/haptics';
import { getPersonaHairColor } from '../lib/personaHairColors';
import { clearPendingNfcAlias, getPendingNfcAlias } from '../lib/pendingNfc';
import { startTaskPolling } from '../lib/taskPolling';
import type { CardDetail } from '../lib/types';

const STATUS_LABELS: Record<string, string> = {
  queued: '小针线排好队啦，马上开始缝～',
  running: '正在敲开你的专属果壳…',
  succeeded: '咚咚！你的果壳小娃诞生啦',
  failed: '小果壳这次没画顺手',
  cancelled: '已取消排队任务',
};

export function ProcessingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const cardId = searchParams.get('cardId') || '';

  const [card, setCard] = useState<CardDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [cancelNotice, setCancelNotice] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [retryingImage, setRetryingImage] = useState(false);
  const [retryNotice, setRetryNotice] = useState<{ versionId: string; message: string } | null>(null);
  const [pollCycle, setPollCycle] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [enteringChat, setEnteringChat] = useState(false);
  const [chatEnterError, setChatEnterError] = useState<string | null>(null);
  const [redrawingAnother, setRedrawingAnother] = useState(false);
  const celebratedVersionRef = useRef<string | null>(null);

  useEffect(() => {
    if (!cardId) {
      setError('链接缺少 cardId 参数，无法恢复生成任务。');
      return;
    }

    setEnteringChat(false);
    setChatEnterError(null);
    setError(null);
    setReconnecting(false);
    let cancelled = false;
    const stopPolling = startTaskPolling(async (signal) => {
      const detail = await api.getCard(cardId, signal);
      if (signal.aborted || cancelled) return false;
      setCard(detail);
      setReconnecting(false);
      const activeVer = detail.versions.find(v => v.id === detail.activeVersionId) ?? detail.versions.at(-1);
      if (activeVer?.status === 'succeeded' && celebratedVersionRef.current !== activeVer.id) {
        celebratedVersionRef.current = activeVer.id;
        haptic('success');
      }
      return activeVer?.status === 'queued' || activeVer?.status === 'running';
    }, (err, retrying) => {
      setReconnecting(retrying);
      if (!retrying) setError(err instanceof Error ? err.message : '查询生成状态失败');
    });

    const clock = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);

    return () => {
      cancelled = true;
      stopPolling();
      clearInterval(clock);
    };
  }, [cardId, pollCycle]);

  const activeVersion =
    card?.versions.find((v) => v.id === card.activeVersionId) ||
    card?.versions[card.versions.length - 1];
  const materialMismatch = activeVersion?.status === 'failed' && activeVersion.errorCode === 'MATERIAL_MISMATCH';
  const canRedrawMaterials = Boolean(materialMismatch && card?.id === cardId && card.photoAvailable &&
    !card.boundDollId && card.remainingAttempts > 0);
  const isRevealed = Boolean(card && activeVersion?.status === 'succeeded' && activeVersion.resultUrl);
  const effectiveDollName = (
    card?.boundDoll?.name ||
    card?.userNickname?.trim() ||
    activeVersion?.suggestedName?.trim() ||
    card?.persona.name ||
    '小果壳'
  ).slice(0, 32);

  const handleEnterChat = async () => {
    if (!card || !activeVersion || enteringChat) return;
    if (card.boundDoll?.id) {
      haptic('light');
      const query = card.boundDoll.nfcAlias
        ? `?entry=nfc&alias=${encodeURIComponent(card.boundDoll.nfcAlias)}`
        : '';
      navigate(`/d/${card.boundDoll.id}/chat${query}`);
      return;
    }

    haptic('medium');
    setEnteringChat(true);
    setChatEnterError(null);
    try {
      const pendingNfc = getPendingNfcAlias() || undefined;
      let bound: { dollId: string; nfcAlias?: string | null };
      try {
        bound = await api.bindCard(
          cardId,
          activeVersion.id,
          effectiveDollName,
          `autobind_${cardId}_${activeVersion.id}`,
          pendingNfc,
        );
      } catch (bindErr) {
        if (pendingNfc && bindErr instanceof ApiError && bindErr.status === 409) {
          bound = await api.bindCard(
            cardId,
            activeVersion.id,
            effectiveDollName,
            `autobind_nonfc_${cardId}_${activeVersion.id}`,
          );
        } else {
          throw bindErr;
        }
      }
      if (bound.nfcAlias) {
        clearPendingNfcAlias();
      }
      haptic('success');
      const query = bound.nfcAlias ? `?entry=nfc&alias=${encodeURIComponent(bound.nfcAlias)}` : '';
      navigate(`/d/${bound.dollId}/chat${query}`);
    } catch (err) {
      setChatEnterError(
        err instanceof ApiError ? err.message : '小果壳还没准备好进屋，请再戳一次或先看看作品卡。',
      );
      setEnteringChat(false);
    }
  };

  const handleRedrawAnother = async () => {
    if (!card || !card.photoAvailable || card.boundDollId || card.remainingAttempts <= 0 || redrawingAnother) {
      return;
    }
    haptic('light');
    setRedrawingAnother(true);
    setChatEnterError(null);
    setElapsedSec(0);
    try {
      await api.redrawCard(cardId, generateIdempotencyKey('redraw'));
      celebratedVersionRef.current = null;
      setCard(null);
      setPollCycle((c) => c + 1);
    } catch (err) {
      setChatEnterError(err instanceof ApiError ? err.message : '暂时没能重画这一版，请稍后再试。');
    } finally {
      setRedrawingAnother(false);
    }
  };

  const handleRedrawMaterials = async () => {
    if (!canRedrawMaterials || !activeVersion || retryingImage) return;
    setRetryingImage(true);
    setRetryNotice(null);
    setElapsedSec(0);
    try {
      await api.retryMaterialMismatch(cardId, activeVersion.id);
      setCard(current => current?.id === cardId ? null : current);
    } catch (err) {
      setRetryNotice({
        versionId: activeVersion.id,
        message: err instanceof ApiError ? err.message : '暂未确认重画任务，正在查询最新进度。',
      });
    } finally {
      setRetryingImage(false);
      setPollCycle(cycle => cycle + 1);
    }
  };

  const handleCancelQueued = async () => {
    if (!activeVersion || cancelling) return;
    setCancelling(true);
    setCancelNotice(null);
    try {
      await api.cancelVersion(activeVersion.id, generateIdempotencyKey('cancel'));
      const refreshed = await api.getCard(cardId);
      setCard(refreshed);
      setCancelNotice('已成功取消排队中的生成任务。');
    } catch (err) {
      if (err instanceof ApiError) {
        setCancelNotice(`[${err.code}] ${err.message}`);
      } else {
        setCancelNotice(err instanceof Error ? err.message : '取消失败');
      }
    } finally {
      setCancelling(false);
    }
  };

  if (error) {
    return (
      <div className="max-w-[680px] mx-auto px-4 sm:px-8 py-8 sm:py-16">
        <div className="studio-card rounded-[10px] p-6 sm:p-8 space-y-4">
          <h1 className="font-editorial text-2xl font-semibold text-[#382A22]">无法恢复任务进度</h1>
          <p className="text-sm text-[#6E5C50]">{error}</p>
          <Link to="/create" className="inline-block text-sm font-medium btn-icon-ghost">
            返回定制台
          </Link>
        </div>
      </div>
    );
  }

  const isInFlight = activeVersion?.status === 'queued' || activeVersion?.status === 'running';
  let materialRecovery = '';
  if (materialMismatch && card) {
    if (canRedrawMaterials) {
      materialRecovery = `沿用原照片和备料清单，重画后再核对材料。剩余 ${card.remainingAttempts} 次重画机会。`;
    } else if (card.boundDollId) {
      materialRecovery = '可在作品详情查看已绑定的版本。';
    } else {
      materialRecovery = card.photoAvailable
        ? '这件作品的重画次数已用完。你可以参考清单，重新定制。'
        : '原照片已过期。你可以参考清单，重新选照片和材料。';
    }
  }

  return (
    <div className="max-w-[700px] mx-auto px-4 sm:px-8 py-6 sm:py-16">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="studio-card rounded-[10px] p-5 sm:p-8 space-y-6 sm:space-y-7"
      >
        <div className="space-y-2">
          <div className="text-[11px] font-mono tracking-wider uppercase text-[#9A887B] flex flex-wrap items-center gap-2">
            <span>TASK · {cardId}</span>
            {activeVersion && (
              <>
                <span aria-hidden="true">/</span>
                <span>V{activeVersion.versionNumber}</span>
                <span aria-hidden="true">/</span>
                <span>{activeVersion.provider}</span>
              </>
            )}
          </div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#382A22]">
            {materialMismatch
              ? '小果壳想换套料试试'
              : activeVersion
                ? STATUS_LABELS[activeVersion.status] || activeVersion.status
                : '小果壳正在赶来路上…'}
          </h1>
          <p className="text-xs sm:text-sm text-[#6E5C50]">
            {materialMismatch
              ? '这次的备料清单帮你留好啦，可以直接按原清单重画。'
              : '机械臂小帮手已在后台偷偷忙活，画好先给你看娃长啥样，喜欢再戳它聊天～'}
          </p>
          {reconnecting && <p role="status" className="text-xs text-[#875220]">连接暂时中断，正在重新查询原任务。</p>}
        </div>

        <div className="p-5 rounded-xl studio-inset space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {isInFlight ? (
                <motion.div
                  animate={{ rotate: [-10, 10, -10], y: [0, -2, 0] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                  className="text-[#4A8276]"
                >
                  <PenTool className="w-4 h-4" />
                </motion.div>
              ) : activeVersion?.status === 'failed' || activeVersion?.status === 'cancelled' ? (
                <XCircle className="w-4 h-4 text-[#B84A39]" />
              ) : null}
              <span className="text-sm font-medium text-[#382A22]">
                {card
                  ? `给 ${card.userNickname} 定制 · ${card.persona.mbti} ${card.persona.name}`
                  : '读取任务信息中…'}
              </span>
            </div>
            <span className="text-sm font-mono tabular-nums text-[#6E5C50]">
              {activeVersion?.latencyMs != null
                ? `${(activeVersion.latencyMs / 1000).toFixed(1)}s`
                : `${elapsedSec}s`}
            </span>
          </div>

          {isInFlight && (
            <div className="h-1 rounded-full bg-[#E8E0D4] overflow-hidden">
              <div className="h-full w-2/5 rounded-full bg-[#4A8276] watercolor-bar" />
            </div>
          )}

          {activeVersion?.errorCode && (
            <div className="p-3 rounded-lg bg-[#FDF2F0] border border-[#E5B8B0] text-xs text-[#9E3D2E]">
              {!materialMismatch && <span className="font-mono font-medium mr-1.5">[{activeVersion.errorCode}]</span>}
              <span>{activeVersion.errorMessage || '生成未成功，可在作品页重新生成或选择模板兜底'}</span>
            </div>
          )}

          {materialMismatch && card?.materialPlan && card.materialPlan.length > 0 && (
            <details className="space-y-3">
              <summary className="cursor-pointer text-sm font-medium text-[#3B5847]">查看备料清单</summary>
              <MaterialPlanList
                materials={card.materialPlan}
                personaMbti={card.persona.mbti}
                fabricChoice={card.fabricChoice}
                personaAccentIds={card.persona.recommendedMaterials}
              />
            </details>
          )}

          {retryNotice && materialMismatch && retryNotice.versionId === activeVersion.id && (
            <p role="status" className="p-3 rounded-lg bg-white border border-[#EAE2D6] text-xs text-[#382A22]">
              {retryNotice.message}
            </p>
          )}

          {cancelNotice && (
            <div className="p-3 rounded-lg bg-white border border-[#EAE2D6] text-xs text-[#382A22]">
              {cancelNotice}
            </div>
          )}
        </div>

        {cardId && (
          <PickupOrderCard
            mode="processing"
            cardId={cardId}
            materials={card?.materialPlan ?? []}
            customerName={card?.userNickname}
            persona={card?.persona}
            fabricChoice={card?.fabricChoice}
          />
        )}

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 pt-4 border-t border-[#EAE2D6]">
          {isInFlight && activeVersion ? (
            <button
              type="button"
              onClick={handleCancelQueued}
              disabled={cancelling}
              className="py-1.5 text-xs font-medium btn-icon-danger whitespace-nowrap text-left sm:text-center"
            >
              {activeVersion.status === 'queued'
                ? cancelling
                  ? '正在取消…'
                  : '取消排队任务'
                : '尝试取消（执行中将返回 409 冲突）'}
            </button>
          ) : materialRecovery ? (
            <p className="text-xs leading-relaxed text-[#6E5C50]">{materialRecovery}</p>
          ) : null}

          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
            {canRedrawMaterials && (
              <button
                type="button"
                onClick={handleRedrawMaterials}
                disabled={retryingImage}
                className="inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm font-medium btn-capsule-primary"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                {retryingImage ? '正在提交重画…' : '按原清单重画'}
              </button>
            )}
            {materialMismatch && card && !canRedrawMaterials && !card.boundDollId && (
              <Link to={`/create?personaId=${encodeURIComponent(card.personaId)}`}
                className="inline-flex min-h-11 items-center justify-center px-5 text-sm font-medium btn-capsule-primary">
                重新定制
              </Link>
            )}
            <Link
              to={`/card/${cardId}`}
              className={`min-h-11 group inline-flex items-center justify-center gap-1.5 px-5 text-sm font-medium whitespace-nowrap ${materialMismatch ? 'btn-paper-soft' : 'btn-capsule-primary'}`}
            >
              <span>查看作品详情</span>
              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {isRevealed && card && activeVersion && (
          <motion.div
            key={`reveal-${activeVersion.id}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="doll-reveal-title"
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#22352C]/60 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="my-auto w-full max-w-[420px] rounded-[24px] border-2 border-[#E4D9C5] bg-[#FCF9F2] p-5 sm:p-6 shadow-[0_24px_60px_-14px_rgba(20,34,27,0.45)] space-y-4"
            >
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DD] bg-[#EFF6F1] px-3 py-1 text-xs font-medium text-[#2F5B4F]">
                  <Sparkles className="w-3.5 h-3.5 text-[#4A8276]" aria-hidden="true" />
                  <span>咚咚！你的果壳小娃诞生啦</span>
                </div>
                <h2
                  id="doll-reveal-title"
                  className="font-editorial text-xl sm:text-2xl font-semibold text-[#382A22] pt-1"
                >
                  {effectiveDollName}
                </h2>
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#6E5C50]">
                  <span className="rounded-md bg-[#F2ECE0] px-2 py-0.5 font-mono font-semibold text-[#4A3B31]">
                    {card.persona.mbti} · {card.persona.name}
                  </span>
                  {(() => {
                    const hair = getPersonaHairColor(card.persona.mbti);
                    return (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E6DAC5] bg-white px-2 py-0.5 text-[11px] text-[#5C3D24]">
                        <img
                          src={hair.swatchImageUrl}
                          alt={hair.colorName}
                          className="h-3 w-5 rounded-[2px] object-cover border border-[#D4C3A3]"
                        />
                        <span>发色 {hair.colorName}</span>
                      </span>
                    );
                  })()}
                </div>
              </div>

              <motion.div
                initial={{ scale: 0.94, rotate: -1.5 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 280, damping: 20, delay: 0.06 }}
                className="mx-auto aspect-square w-full max-w-[260px] sm:max-w-[290px] rounded-2xl border-2 border-[#EAE0CF] bg-white p-3 shadow-[0_8px_22px_-8px_rgba(56,42,34,0.18)] flex items-center justify-center overflow-hidden"
              >
                <SafeImage
                  src={activeVersion.resultUrl}
                  alt={effectiveDollName}
                  className="w-full h-full object-contain"
                  fallbackTitle={effectiveDollName}
                />
              </motion.div>

              <div className="rounded-2xl border border-[#DCE5DD] bg-white/90 px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed text-[#46372E] text-center">
                「嗨～我刚从果壳里钻出来
                {card.persona.tagline ? `，听说我${card.persona.tagline}` : ''}
                ，快戳我聊两句嘛！」
              </div>

              <PickupOrderCard
                mode="chat-banner"
                cardId={cardId}
                materials={card.materialPlan ?? []}
                hideCardLink
              />

              {chatEnterError && (
                <p
                  role="alert"
                  className="rounded-xl border border-[#E5B8B0] bg-[#FDF2F0] px-3 py-2 text-xs text-[#9E3D2E]"
                >
                  {chatEnterError}
                </p>
              )}

              <div className="space-y-2.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => void handleEnterChat()}
                  disabled={enteringChat || redrawingAnother}
                  className="btn-capsule-primary inline-flex min-h-12 w-full items-center justify-center gap-2 px-5 text-[15px] font-semibold shadow-sm disabled:opacity-60"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {enteringChat
                      ? '正在带你去见它…'
                      : `戳我，和 ${effectiveDollName} 聊两句～`}
                  </span>
                </button>

                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-[#6E5C50]">
                  {!card.boundDoll && card.remainingAttempts > 0 && card.photoAvailable && (
                    <button
                      type="button"
                      onClick={() => void handleRedrawAnother()}
                      disabled={enteringChat || redrawingAnother}
                      className="inline-flex items-center gap-1 py-1 hover:text-[#2F5B4F] transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${redrawingAnother ? 'animate-spin' : ''}`} aria-hidden="true" />
                      <span>
                        {redrawingAnother
                          ? '正在准备重画…'
                          : `再画一版试试（剩 ${card.remainingAttempts} 次）`}
                      </span>
                    </button>
                  )}
                  <Link
                    to={`/card/${cardId}`}
                    className="inline-flex items-center gap-1 py-1 hover:text-[#2F5B4F] underline underline-offset-2 transition-colors"
                  >
                    <ClipboardList className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>查看备料与作品卡</span>
                  </Link>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
