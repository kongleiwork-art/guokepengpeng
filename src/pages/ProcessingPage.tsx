import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, PenTool, RefreshCw, XCircle } from 'lucide-react';
import { MaterialPlanList } from '../components/MaterialPlanList';
import { PickupOrderCard } from '../components/PickupOrderCard';
import { api, ApiError, generateIdempotencyKey } from '../lib/api';
import { clearPendingNfcAlias, getPendingNfcAlias } from '../lib/pendingNfc';
import { startTaskPolling } from '../lib/taskPolling';
import type { CardDetail } from '../lib/types';

const STATUS_LABELS: Record<string, string> = {
  queued: '正在排队等待生成队列',
  running: '正在绘制专属果壳娃娃形象',
  succeeded: '绘制完成，正在为你开启聊天',
  failed: '生成未能完成',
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
  const autoBindStartedRef = useRef(false);

  useEffect(() => {
    if (!cardId) {
      setError('链接缺少 cardId 参数，无法恢复生成任务。');
      return;
    }

    autoBindStartedRef.current = false;
    setEnteringChat(false);
    setError(null);
    setReconnecting(false);
    let cancelled = false;
    const stopPolling = startTaskPolling(async (signal) => {
      const detail = await api.getCard(cardId, signal);
      if (signal.aborted || cancelled) return false;
      setCard(detail);
      setReconnecting(false);
      const activeVer = detail.versions.find(v => v.id === detail.activeVersionId) ?? detail.versions.at(-1);
      if (activeVer?.status === 'succeeded' && !autoBindStartedRef.current) {
        autoBindStartedRef.current = true;
        setEnteringChat(true);
        void (async () => {
          try {
            if (detail.boundDoll?.id) {
              if (!cancelled) {
                navigate(`/d/${detail.boundDoll.id}/chat`, { replace: true });
              }
              return;
            }
            const dollName = (
              detail.userNickname?.trim() ||
              activeVer.suggestedName?.trim() ||
              detail.persona.name
            ).slice(0, 32);
            const pendingNfc = getPendingNfcAlias() || undefined;
            let bound: { dollId: string; nfcAlias?: string | null };
            try {
              bound = await api.bindCard(
                cardId,
                activeVer.id,
                dollName,
                `autobind_${cardId}`,
                pendingNfc,
              );
            } catch (bindErr) {
              if (pendingNfc && bindErr instanceof ApiError && bindErr.status === 409) {
                bound = await api.bindCard(
                  cardId,
                  activeVer.id,
                  dollName,
                  `autobind_nonfc_${cardId}`,
                );
              } else {
                throw bindErr;
              }
            }
            if (bound.nfcAlias) {
              clearPendingNfcAlias();
            }
            if (!cancelled) {
              const query = bound.nfcAlias
                ? `?entry=nfc&alias=${encodeURIComponent(bound.nfcAlias)}`
                : '';
              navigate(`/d/${bound.dollId}/chat${query}`, { replace: true });
            }
          } catch {
            if (!cancelled) {
              navigate(`/card/${cardId}`, { replace: true });
            }
          }
        })();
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
  }, [cardId, navigate, pollCycle]);

  const activeVersion =
    card?.versions.find((v) => v.id === card.activeVersionId) ||
    card?.versions[card.versions.length - 1];
  const materialMismatch = activeVersion?.status === 'failed' && activeVersion.errorCode === 'MATERIAL_MISMATCH';
  const canRedrawMaterials = Boolean(materialMismatch && card?.id === cardId && card.photoAvailable &&
    !card.boundDollId && card.remainingAttempts > 0);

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
            {enteringChat
              ? '绘制完成，正在为你打开聊天室…'
              : materialMismatch
                ? '材料核对未通过'
                : activeVersion
                  ? STATUS_LABELS[activeVersion.status] || activeVersion.status
                  : '正在同步任务状态…'}
          </h1>
          <p className="text-xs sm:text-sm text-[#6E5C50]">
            {enteringChat
              ? '无需等待机械臂取料，备料进度会在聊天室上方同步提醒。'
              : materialMismatch
                ? '这次的备料清单已保留。'
                : '机械臂已在后台同步备料，画完立即就能和你的娃娃聊天。'}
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
    </div>
  );
}
