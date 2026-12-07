import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Hand,
  Loader2,
  PackageCheck,
  RotateCcw,
  Ticket,
  X,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { haptic } from '../lib/haptics';
import { formatMaterialAmount } from '../lib/materialAmounts';
import { isDollBodyMaterial } from '../lib/materialCategories';
import {
  clearCardPickupRecord,
  clearDraftPickupRecord,
  emitPickupOrderSync,
  getOrCreateCardPickupKey,
  getOrCreateDraftPickupKey,
  getSavedCardPickupOrderId,
  getSavedDraftPickupOrderId,
  hasPendingDraftPickupKey,
  saveCardPickupOrderId,
  saveDraftPickupOrderId,
  subscribePickupOrderSync,
} from '../lib/pickupStorage';
import type { AccessoryOption, PickupOrder, PickupOrderStatus } from '../lib/types';

export interface PickupOrderCardProps {
  mode: 'create' | 'card' | 'processing' | 'chat-banner';
  cardId?: string | null;
  materials: AccessoryOption[];
  customerName?: string;
  persona?: { id?: string; mbti?: string; name?: string } | null;
  fabricChoice?: { id: string; variant: string } | null;
  onOrderChange?: (order: PickupOrder | null) => void;
  hideCardLink?: boolean;
  className?: string;
}

const POLL_INTERVAL_MS = 2000;
const POLL_DEDUPE_WINDOW_MS = 1500;

// Module-level guards so multiple mounted PickupOrderCard instances (e.g. CreatePage mobile steps)
// never double-poll or fire duplicate ready haptics for the same order.
const lastPollAtByOrderId = new Map<string, number>();
const notifiedReadyOrderIds = new Set<string>();

function pickMostRelevantOrder(orders: PickupOrder[]): PickupOrder | null {
  if (orders.length === 0) return null;
  const sorted = [...orders].sort((a, b) => {
    const aDone = a.status === 'picked_up' ? 1 : 0;
    const bDone = b.status === 'picked_up' ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    return b.ticketSeq - a.ticketSeq;
  });
  return sorted[0] ?? null;
}

function getStatusPillMeta(status: PickupOrderStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'pending':
      return {
        label: '待接单',
        className: 'bg-[#FEF4DE] text-[#875220] border-[#E7C98A]',
      };
    case 'accepted':
      return {
        label: '机械臂取料中',
        className: 'bg-[#E6F3EE] text-[#26544A] border-[#B6D6C9]',
      };
    case 'manual_fallback':
      return {
        label: '人工备料中',
        className: 'bg-[#FEF3D8] text-[#8A4F12] border-[#E5BE6E]',
      };
    case 'ready':
      return {
        label: '可领取',
        className: 'bg-[#1D7A52] text-white border-[#176443]',
      };
    case 'picked_up':
      return {
        label: '已领取',
        className: 'bg-[#EDE7DC] text-[#6E5C50] border-[#D8CEBE]',
      };
  }
}

type StepVisualState = 'done' | 'active' | 'amber' | 'ready' | 'upcoming';

function getProgressStepStates(status: PickupOrderStatus): [StepVisualState, StepVisualState, StepVisualState] {
  switch (status) {
    case 'pending':
      return ['active', 'upcoming', 'upcoming'];
    case 'accepted':
      return ['done', 'active', 'upcoming'];
    case 'manual_fallback':
      return ['done', 'amber', 'upcoming'];
    case 'ready':
      return ['done', 'done', 'ready'];
    case 'picked_up':
      return ['done', 'done', 'done'];
  }
}

export function PickupOrderCard({
  mode,
  cardId,
  materials,
  customerName,
  persona,
  fabricChoice,
  onOrderChange,
  hideCardLink = false,
  className = '',
}: PickupOrderCardProps) {
  const cleanCardId = cardId?.trim() || null;
  const syncScope = cleanCardId ? `card:${cleanCardId}` : 'draft';

  const [order, setOrder] = useState<PickupOrder | null>(null);
  const [restoring, setRestoring] = useState<boolean>(() => {
    if (cleanCardId) return true;
    return Boolean(getSavedDraftPickupOrderId() || hasPendingDraftPickupKey());
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pollReconnecting, setPollReconnecting] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const submittingRef = useRef(false);
  const prevStatusRef = useRef<PickupOrderStatus | null>(null);
  const onOrderChangeRef = useRef(onOrderChange);
  onOrderChangeRef.current = onOrderChange;

  const robotShell = useMemo(
    () => materials.find(isDollBodyMaterial) ?? materials[0] ?? null,
    [materials],
  );
  const robotShellAmountText = useMemo(() => {
    const firstAmount = robotShell?.amounts?.[0];
    return firstAmount ? formatMaterialAmount(firstAmount) : '';
  }, [robotShell]);
  const manualPreviewCount = Math.max(0, materials.length - (robotShell ? 1 : 0));

  // Keep multiple mounted instances in the same scope (e.g. CreatePage mobile steps) in sync.
  useEffect(() => {
    return subscribePickupOrderSync(syncScope, (syncedOrder) => {
      setOrder((prev) => {
        if (prev?.id === syncedOrder?.id && prev?.updatedAt === syncedOrder?.updatedAt && prev?.status === syncedOrder?.status) {
          return prev;
        }
        return syncedOrder;
      });
      if (syncedOrder) {
        prevStatusRef.current = syncedOrder.status;
        if (syncedOrder.status !== 'ready' && syncedOrder.status !== 'picked_up') {
          notifiedReadyOrderIds.delete(syncedOrder.id);
        }
      } else {
        prevStatusRef.current = null;
      }
      onOrderChangeRef.current?.(syncedOrder);
    });
  }, [syncScope]);

  // Restore existing pickup order on mount or when cardId changes.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function restoreOrder() {
      const savedCardOrderId = cleanCardId ? getSavedCardPickupOrderId(cleanCardId) : null;
      const savedDraftOrderId = !cleanCardId ? getSavedDraftPickupOrderId() : null;
      const shouldCheckPendingDraft = !cleanCardId && !savedDraftOrderId && hasPendingDraftPickupKey();

      if (cleanCardId) {
        setOrder((prev) => (prev && prev.cardId !== cleanCardId ? null : prev));
      }

      if (!cleanCardId && !savedDraftOrderId && !shouldCheckPendingDraft) {
        setRestoring(false);
        return;
      }

      setRestoring(true);
      try {
        let found: PickupOrder | null = null;

        if (cleanCardId) {
          const byCard = await api.listMyPickupOrders({ cardId: cleanCardId }, controller.signal);
          if (!active || controller.signal.aborted) return;
          found = pickMostRelevantOrder(byCard.orders);

          if (!found && savedCardOrderId) {
            const byId = await api.listMyPickupOrders({ id: savedCardOrderId }, controller.signal);
            if (!active || controller.signal.aborted) return;
            found = pickMostRelevantOrder(byId.orders);
            if (found && !found.cardId) {
              void api.linkPickupOrderCard(found.id, cleanCardId).catch(() => {});
            }
          }

          if (found) {
            saveCardPickupOrderId(cleanCardId, found.id);
          } else if (savedCardOrderId) {
            clearCardPickupRecord(cleanCardId);
          }
        } else if (savedDraftOrderId) {
          const byId = await api.listMyPickupOrders({ id: savedDraftOrderId }, controller.signal);
          if (!active || controller.signal.aborted) return;
          found = pickMostRelevantOrder(byId.orders);
          if (found) {
            saveDraftPickupOrderId(found.id);
          } else {
            clearDraftPickupRecord();
          }
        } else if (shouldCheckPendingDraft) {
          const mine = await api.listMyPickupOrders(undefined, controller.signal);
          if (!active || controller.signal.aborted) return;
          const activeUnlinked = mine.orders.filter(
            (item) => !item.cardId && item.status !== 'picked_up',
          );
          found = pickMostRelevantOrder(activeUnlinked);
          if (found) {
            saveDraftPickupOrderId(found.id);
          }
        }

        if (!active || controller.signal.aborted) return;
        if (found) {
          prevStatusRef.current = found.status;
          if (found.status === 'ready') {
            notifiedReadyOrderIds.add(found.id);
          }
          setOrder(found);
          onOrderChangeRef.current?.(found);
          emitPickupOrderSync(syncScope, found);
        } else {
          setOrder((prev) => (prev && cleanCardId && prev.cardId !== cleanCardId ? null : prev));
        }
      } catch {
        // Silent restore failure: keep local storage intact so refresh/retry remains safe.
      } finally {
        if (active) setRestoring(false);
      }
    }

    void restoreOrder();
    return () => {
      active = false;
      controller.abort();
    };
  }, [cleanCardId, syncScope]);

  // Auto-poll active order every 2000ms until status reaches 'picked_up'.
  const activeOrderId = order?.id ?? null;
  const isPickedUp = order?.status === 'picked_up';

  useEffect(() => {
    if (!activeOrderId || isPickedUp) {
      setPollReconnecting(false);
      return;
    }

    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let activeController: AbortController | null = null;

    const scheduleNext = () => {
      if (stopped) return;
      timer = setTimeout(() => {
        void pollOnce();
      }, POLL_INTERVAL_MS);
    };

    const pollOnce = async () => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.hidden) {
        scheduleNext();
        return;
      }

      const now = Date.now();
      const lastPolled = lastPollAtByOrderId.get(activeOrderId) ?? 0;
      if (now - lastPolled < POLL_DEDUPE_WINDOW_MS) {
        scheduleNext();
        return;
      }
      lastPollAtByOrderId.set(activeOrderId, now);

      const controller = new AbortController();
      activeController = controller;

      try {
        const res = await api.listMyPickupOrders({ id: activeOrderId }, controller.signal);
        if (stopped || controller.signal.aborted) return;
        setPollReconnecting(false);
        const latest = res.orders.find((item) => item.id === activeOrderId) ?? res.orders[0];
        if (latest) {
          const prevStatus = prevStatusRef.current;
          if (latest.status !== 'ready' && latest.status !== 'picked_up') {
            notifiedReadyOrderIds.delete(latest.id);
          }
          if (
            prevStatus &&
            prevStatus !== 'ready' &&
            latest.status === 'ready' &&
            !notifiedReadyOrderIds.has(latest.id)
          ) {
            notifiedReadyOrderIds.add(latest.id);
            haptic('success');
          }
          prevStatusRef.current = latest.status;
          setOrder(latest);
          onOrderChangeRef.current?.(latest);
          emitPickupOrderSync(syncScope, latest);
          if (latest.status === 'picked_up') {
            stopped = true;
            return;
          }
        }
      } catch {
        if (!stopped && !controller.signal.aborted) {
          setPollReconnecting(true);
        }
      } finally {
        if (activeController === controller) {
          activeController = null;
        }
        if (!stopped) {
          scheduleNext();
        }
      }
    };

    const onVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden && !stopped) {
        if (timer) clearTimeout(timer);
        void pollOnce();
      }
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    scheduleNext();

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      activeController?.abort();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    };
  }, [activeOrderId, isPickedUp, syncScope]);

  const handleSubmitOrder = async () => {
    if (submittingRef.current || submitting || materials.length === 0) return;

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    haptic('medium');

    try {
      const materialIds = materials.map((item) => item.id);
      // CRITICAL idempotency rule: persist key in localStorage BEFORE invoking createPickupOrder.
      const idempotencyKey = cleanCardId
        ? getOrCreateCardPickupKey(cleanCardId)
        : getOrCreateDraftPickupKey(
            JSON.stringify({
              personaId: persona?.id ?? '',
              materialIds: [...materialIds].sort(),
              fabricId: fabricChoice?.id ?? '',
              fabricVariant: fabricChoice?.variant ?? '',
            }),
          );

      const { order: created } = await api.createPickupOrder({
        idempotencyKey,
        cardId: cleanCardId,
        customerName: customerName?.trim() || undefined,
        personaId: persona?.id || undefined,
        personaMbti: persona?.mbti || undefined,
        personaName: persona?.name || undefined,
        materialIds,
        fabricChoice: fabricChoice ?? null,
      });

      if (cleanCardId) {
        saveCardPickupOrderId(cleanCardId, created.id);
      } else {
        saveDraftPickupOrderId(created.id);
      }

      prevStatusRef.current = created.status;
      if (created.status === 'ready' && !notifiedReadyOrderIds.has(created.id)) {
        notifiedReadyOrderIds.add(created.id);
      }
      setOrder(created);
      onOrderChangeRef.current?.(created);
      emitPickupOrderSync(syncScope, created);
      haptic('success');
    } catch (err) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : '提交取料失败，请稍后重试（重试不会重复生成取料号）。',
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleStartFreshOrder = () => {
    haptic('selection');
    if (cleanCardId) {
      clearCardPickupRecord(cleanCardId);
    } else {
      clearDraftPickupRecord();
    }
    prevStatusRef.current = null;
    setSubmitError(null);
    setOrder(null);
    onOrderChangeRef.current?.(null);
    emitPickupOrderSync(syncScope, null);
  };

  // Processing and chat-banner modes stay completely invisible when no pickup order exists.
  if ((mode === 'processing' || mode === 'chat-banner') && !order) {
    return null;
  }

  // Chat banner renders a slim non-blocking live strip above the chat workspace.
  if (mode === 'chat-banner' && order) {
    if (bannerDismissed || order.status === 'picked_up') {
      return null;
    }
    const isBannerReady = order.status === 'ready';
    const isBannerFallback = order.status === 'manual_fallback';
    const bannerClass = isBannerReady
      ? 'border-[#2A8A5C] bg-[#1D7A52] text-white shadow-sm'
      : isBannerFallback
        ? 'border-[#E5BE6E] bg-[#FEF4DC] text-[#7A440E]'
        : 'border-[#C6DACB] bg-[#F5F9F6] text-[#23473C]';

    return (
      <div
        role="status"
        aria-live="polite"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors ${bannerClass} ${className}`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
              isBannerReady
                ? 'bg-white/20 text-white'
                : isBannerFallback
                  ? 'bg-[#F8DFA8] text-[#6E3D0C]'
                  : 'bg-[#E2EFE8] text-[#1E4739]'
            }`}
          >
            {isBannerReady ? (
              <PackageCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : isBannerFallback ? (
              <Hand className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Bot className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>取料号 {order.ticketCode}</span>
          </span>
          <span className="truncate font-medium">
            {isBannerReady
              ? `叮咚！${order.ticketCode} 号材料盘备好啦，随时来取料台抱走哦～`
              : isBannerFallback
                ? `已保住原号 ${order.ticketCode}，工坊小伙伴正在手工帮你配齐，放心继续聊～`
                : `机械臂小帮手正在后台偷偷帮你挑果壳（${order.robotShellLabel}），不用等它，先和娃玩吧～`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {cleanCardId && !hideCardLink && (
            <Link
              to={`/card/${encodeURIComponent(cleanCardId)}`}
              className={`inline-flex items-center gap-1 text-[11px] font-medium underline underline-offset-2 whitespace-nowrap ${
                isBannerReady
                  ? 'text-[#E7F8EF] hover:text-white'
                  : isBannerFallback
                    ? 'text-[#7A440E]'
                    : 'text-[#3B6B5C]'
              }`}
            >
              <span>作品与备料</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="收起取料提示"
            className={`rounded-md p-1 transition-colors ${
              isBannerReady ? 'hover:bg-white/15 text-white/90' : 'hover:bg-black/5 opacity-70'
            }`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // Create / card mode renders nothing if there are no materials and no active order.
  if (!order && materials.length === 0) {
    return null;
  }

  // While checking a known saved orderId, avoid flashing the submit form momentarily.
  if (!order && restoring) {
    return (
      <div
        role="status"
        className={`rounded-2xl border border-[#DCE5DD] bg-[#FAF8F2] px-3.5 py-3 text-xs text-[#6E5C50] flex items-center gap-2 ${className}`}
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4A8276] shrink-0" />
        <span>正在同步取料号状态…</span>
      </div>
    );
  }

  // State 1: No active pickup order yet — compact craft submit card beneath MaterialPlanList
  if (!order) {
    return (
      <section
        aria-label="现场机械臂取料"
        className={`rounded-2xl border border-[#C8DCD1] bg-[#FFFDF9] p-3.5 sm:p-4 space-y-3 shadow-[0_2px_10px_-4px_rgba(42,74,58,0.12)] ${className}`}
      >
        <div className="flex items-start gap-2.5">
          {robotShell?.referenceImageUrl ? (
            <img
              src={robotShell.referenceImageUrl}
              alt={robotShell.label}
              loading="lazy"
              className="w-11 h-11 rounded-xl border border-[#E5DDD0] bg-white object-contain p-1 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-xl bg-[#EAF3EE] border border-[#C8DCD1] flex items-center justify-center shrink-0 text-[#3B5847]">
              <Bot className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#2C4B3C]">
                <Ticket className="w-3.5 h-3.5 text-[#4A8276]" aria-hidden="true" />
                <span>现场取料 · 领取取料号</span>
              </span>
            </div>
            {robotShell && (
              <p className="text-xs leading-relaxed text-[#4A3B31]">
                机械臂夹取：
                <strong className="font-semibold text-[#26544A]">{robotShell.label}</strong>
                {robotShellAmountText ? `（${robotShellAmountText}）` : ''}
                {manualPreviewCount > 0
                  ? ` · 其余 ${manualPreviewCount} 项手工配齐`
                  : ' · 其余手工配齐'}
              </p>
            )}
          </div>
        </div>

        {submitError && (
          <p
            role="alert"
            className="rounded-lg border border-[#E5B8B0] bg-[#FDF2F0] px-2.5 py-2 text-xs text-[#9E3D2E]"
          >
            {submitError}
          </p>
        )}

        <div className="space-y-1.5">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmitOrder()}
            className="btn-capsule-primary inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm font-medium disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>正在提交取料…</span>
              </>
            ) : (
              <>
                <Ticket className="w-4 h-4" aria-hidden="true" />
                <span>提交取料 · 领取取料号</span>
              </>
            )}
          </button>
          <p className="text-[11.5px] leading-relaxed text-[#6E5C50]">
            点下方「生成专属娃娃」也会自动悄悄派单给机械臂小帮手哦；无需等它，画完就能先见娃再开聊～
          </p>
        </div>
      </section>
    );
  }

  // State 2: Active pickup order ticket card
  const pill = getStatusPillMeta(order.status);
  const stepStates = getProgressStepStates(order.status);
  const steps = [
    { key: 1, label: '1 已下单', state: stepStates[0] },
    { key: 2, label: '2 备料中', state: stepStates[1] },
    { key: 3, label: '3 可领取', state: stepStates[2] },
  ] as const;

  const isReady = order.status === 'ready';
  const isFallback = order.status === 'manual_fallback';
  const isDone = order.status === 'picked_up';

  const cardSurfaceClass = isReady
    ? 'border-2 border-[#2A8A5C] bg-gradient-to-br from-[#EAF8F1] via-[#F4FCF7] to-[#E2F5EB] shadow-[0_8px_24px_-8px_rgba(29,122,82,0.3)]'
    : isFallback
    ? 'border border-[#DFBA68] bg-gradient-to-br from-[#FFFBF0] to-[#FEF5DF] shadow-[0_4px_16px_-6px_rgba(138,79,18,0.18)]'
    : isDone
    ? 'border border-[#DCD2C2] bg-[#F5F1E9]'
    : 'atelier-passport border border-[#C6DACB] shadow-[0_4px_18px_-6px_rgba(47,91,79,0.2)]';

  return (
    <section
      aria-label={`取料号 ${order.ticketCode}`}
      aria-live="polite"
      className={`rounded-2xl p-4 sm:p-5 space-y-3.5 transition-colors ${cardSurfaceClass} ${className}`}
    >
      {/* Ticket Code Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-[#6E5C50]">
            <Ticket className="w-3.5 h-3.5 text-[#4A8276]" aria-hidden="true" />
            <span>取料号</span>
            {!isDone && (
              <span className="inline-flex items-center gap-1 text-[10.5px] text-[#4A8276] ml-1">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#4A8276] opacity-75" />
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-[#3B7667]" />
                </span>
                <span>{pollReconnecting ? '重连中' : '实时状态'}</span>
              </span>
            )}
          </div>
          <div
            className={`font-mono text-4xl sm:text-5xl font-bold tracking-wider tabular-nums leading-none ${
              isReady
                ? 'text-[#155C3D]'
                : isFallback
                ? 'text-[#7A4510]'
                : isDone
                ? 'text-[#7D6C5F]'
                : 'text-[#23473C]'
            }`}
          >
            {order.ticketCode}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${pill.className}`}
          >
            {isReady && <PackageCheck className="w-3.5 h-3.5" aria-hidden="true" />}
            {order.status === 'pending' && <Clock className="w-3.5 h-3.5" aria-hidden="true" />}
            {order.status === 'accepted' && <Bot className="w-3.5 h-3.5" aria-hidden="true" />}
            {isFallback && <Hand className="w-3.5 h-3.5" aria-hidden="true" />}
            {isDone && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{pill.label}</span>
          </span>
          {order.personaMbti && (
            <span className="text-[11px] font-mono text-[#7D6C5F]">
              {order.personaMbti}
              {order.personaName ? ` · ${order.personaName}` : ''}
            </span>
          )}
        </div>
      </div>

      {/* 3-Step Visual Progress Strip */}
      <ol
        aria-label="取料进度"
        className="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-dashed border-[#D6CBB8]"
      >
        {steps.map((step) => {
          const badgeClass =
            step.state === 'ready'
              ? 'bg-[#1D7A52] text-white border-[#176443] font-semibold'
              : step.state === 'amber'
              ? 'bg-[#FCE8BC] text-[#7D4710] border-[#E1B65A] font-semibold'
              : step.state === 'active'
              ? 'bg-[#E3F1EA] text-[#1F5143] border-[#9EC5B5] font-semibold'
              : step.state === 'done'
              ? 'bg-[#EEF5F0] text-[#356352] border-[#C6DACB] font-medium'
              : 'bg-white/70 text-[#9A887B] border-[#E5DDD0]';

          return (
            <li
              key={step.key}
              className={`flex items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] whitespace-nowrap ${badgeClass}`}
            >
              {step.state === 'done' && <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
              {step.state === 'ready' && <PackageCheck className="w-3 h-3 shrink-0" aria-hidden="true" />}
              <span>{step.label}</span>
            </li>
          );
        })}
      </ol>

      {/* Status-Specific Banner */}
      {order.status === 'pending' && (
        <div className="rounded-xl border border-[#E7D4AE] bg-[#FFFBF2] px-3 py-2.5 text-xs leading-relaxed text-[#6E471E]">
          取料号 <strong className="font-mono font-bold text-[#382A22]">{order.ticketCode}</strong> 已飞去取料台啦，机械臂小帮手马上开工，不用等它，画完就能先见娃再聊天～
        </div>
      )}

      {order.status === 'accepted' && (
        <div className="rounded-xl border border-[#BBD8CB] bg-[#EFF8F4] px-3 py-2.5 text-xs leading-relaxed text-[#214D40]">
          机械臂小帮手接单啦，正在后台帮你夹「
          <strong className="font-semibold">{order.robotShellLabel}</strong>」，不用等它，先去和娃聊两句吧～
        </div>
      )}

      {order.status === 'manual_fallback' && (
        <div className="rounded-xl border border-[#E5BE6E] bg-[#FEF4DC] px-3 py-2.5 text-xs leading-relaxed text-[#7A440E] space-y-1">
          <div className="flex items-start gap-1.5 font-medium">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#B46B17]" aria-hidden="true" />
            <span>
              已保留原号 <strong className="font-mono font-bold">{order.ticketCode}</strong> ·
              转为工坊人工备料，正在为你配齐
            </span>
          </div>
          {order.fallbackReason && (
            <p className="text-[11px] text-[#8E5B24] pl-5">{order.fallbackReason}</p>
          )}
        </div>
      )}

      {order.status === 'ready' && (
        <div className="rounded-xl border border-[#2A8A5C] bg-[#1D7A52] px-3.5 py-3 text-white space-y-1 shadow-xs">
          <div className="flex items-center gap-1.5 text-sm font-bold tracking-wide">
            <PackageCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>叮咚！备好可领啦～</span>
          </div>
          <p className="text-xs leading-relaxed text-[#E7F8EF]">
            请凭取料号 <strong className="font-mono font-bold text-white underline underline-offset-2">{order.ticketCode}</strong> 来取料台抱走你的果壳材料盘！
          </p>
        </div>
      )}

      {order.status === 'picked_up' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DED5C6] bg-white/75 px-3 py-2.5 text-xs text-[#6E5C50]">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#5D8775]" aria-hidden="true" />
            <span>已领取 · 祝你手作开心</span>
          </span>
          {mode === 'create' && materials.length > 0 && (
            <button
              type="button"
              onClick={handleStartFreshOrder}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D4C9B8] bg-[#FAF7F2] px-2.5 py-1 text-[11px] font-medium text-[#3B5847] hover:border-[#4A8276] hover:bg-[#EFF5F0] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>提交新取料单</span>
            </button>
          )}
        </div>
      )}

      {/* Compact Shell & Manual Items Summary */}
      <div className="rounded-xl border border-[#E5DDD0]/90 bg-white/80 px-3 py-2 text-[11.5px] text-[#5B4B3E] space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <span>
            机械臂果壳：<strong className="font-medium text-[#2F5B4F]">{order.robotShellLabel}</strong>
          </span>
          {order.robotShellQty && (
            <span className="text-[11px] tabular-nums text-[#6E5C50]">{order.robotShellQty}</span>
          )}
        </div>
        {order.manualItems.length > 0 && (
          <p className="text-[11px] text-[#7D6C5F] line-clamp-2">
            手工配料（{order.manualItems.length} 项）：
            {order.manualItems.map((item) => item.label).join('、')}
          </p>
        )}
      </div>
    </section>
  );
}
