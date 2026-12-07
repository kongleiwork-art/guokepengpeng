import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bot,
  CheckCircle2,
  Clock,
  Hand,
  Loader2,
  Package,
  Play,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { haptic } from '../lib/haptics';
import type {
  PickupOrder,
  PickupOrderCounts,
  PickupOrderStatus,
} from '../lib/types';

type DeskFilter = 'active' | 'all';
type PickupOrderAction = 'accept' | 'fallback' | 'ready' | 'picked_up' | 'reopen';

const POLL_INTERVAL_MS = 2000;
const MUTE_STORAGE_KEY = 'nutshell_pickup_desk_muted_v1';

const EMPTY_COUNTS: PickupOrderCounts = {
  pending: 0,
  inProgress: 0,
  ready: 0,
  pickedUp: 0,
  total: 0,
};

const STATUS_META: Record<
  PickupOrderStatus,
  {
    label: string;
    pillClass: string;
    dotClass: string;
    cardAccentClass: string;
  }
> = {
  pending: {
    label: '待接单',
    pillClass: 'bg-amber-100 text-amber-950 border-amber-400',
    dotClass: 'bg-amber-500 animate-pulse',
    cardAccentClass: 'border-l-4 border-l-amber-500',
  },
  accepted: {
    label: '机械臂取料中',
    pillClass: 'bg-[#E3F3EE] text-[#1D5449] border-[#4A8276]',
    dotClass: 'bg-[#4A8276]',
    cardAccentClass: 'border-l-4 border-l-[#4A8276]',
  },
  manual_fallback: {
    label: '人工备料中',
    pillClass: 'bg-orange-100 text-orange-950 border-orange-400',
    dotClass: 'bg-orange-500',
    cardAccentClass: 'border-l-4 border-l-orange-500',
  },
  ready: {
    label: '可领取',
    pillClass: 'bg-emerald-100 text-emerald-950 border-emerald-500',
    dotClass: 'bg-emerald-600',
    cardAccentClass: 'border-l-4 border-l-emerald-600',
  },
  picked_up: {
    label: '已领走',
    pillClass: 'bg-[#EDE7DD] text-[#6E5E52] border-[#D6CBB8]',
    dotClass: 'bg-[#9E8F82]',
    cardAccentClass: 'border-l-4 border-l-[#C5B8A8] opacity-85',
  },
};

const STATUS_SORT_PRIORITY: Record<PickupOrderStatus, number> = {
  pending: 0,
  accepted: 1,
  manual_fallback: 2,
  ready: 3,
  picked_up: 4,
};

function formatClockTime(value: string | Date | null | undefined): string {
  if (!value) return '--:--:--';
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value.trim())) {
    date = new Date(value.trim().replace(' ', 'T') + 'Z');
  } else {
    date = new Date(value);
  }
  if (Number.isNaN(date.getTime())) return '--:--:--';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function readInitialMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function computeCounts(orders: PickupOrder[]): PickupOrderCounts {
  let pending = 0;
  let inProgress = 0;
  let ready = 0;
  let pickedUp = 0;
  for (const order of orders) {
    if (order.status === 'pending') pending += 1;
    else if (order.status === 'accepted' || order.status === 'manual_fallback') inProgress += 1;
    else if (order.status === 'ready') ready += 1;
    else if (order.status === 'picked_up') pickedUp += 1;
  }
  return {
    pending,
    inProgress,
    ready,
    pickedUp,
    total: orders.length,
  };
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function PickupDeskPage() {
  const [orders, setOrders] = useState<PickupOrder[]>([]);
  const [counts, setCounts] = useState<PickupOrderCounts>(EMPTY_COUNTS);
  const [filter, setFilter] = useState<DeskFilter>('active');
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [newOrderNotice, setNewOrderNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(readInitialMuted);
  const [updatingByOrder, setUpdatingByOrder] = useState<
    Record<string, PickupOrderAction | undefined>
  >({});
  const [orderErrors, setOrderErrors] = useState<Record<string, string | undefined>>({});

  const mutedRef = useRef(muted);
  const maxSeenSeqRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const inFlightRef = useRef(false);
  const activeControllerRef = useRef<AbortController | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new AudioCtor();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const playOrderChime = useCallback(
    (soft = false) => {
      try {
        const ctx = ensureAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime + 0.015;
        const notes = [
          { freq: 1046.5, start: now, duration: 0.24, peak: soft ? 0.08 : 0.16 }, // C6
          { freq: 1318.51, start: now + 0.14, duration: 0.36, peak: soft ? 0.09 : 0.18 }, // E6
        ];

        for (const note of notes) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(note.freq, note.start);

          gain.gain.setValueAtTime(0.0001, note.start);
          gain.gain.linearRampToValueAtTime(note.peak, note.start + 0.018);
          gain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.duration);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(note.start);
          osc.stop(note.start + note.duration + 0.02);
        }
      } catch {
        // Ignore browser autoplay or Web Audio restrictions
      }
    },
    [ensureAudioContext]
  );

  // Unlock AudioContext on first user gesture so background polls can reliably chime
  useEffect(() => {
    const handleUnlock = () => {
      if (!mutedRef.current) {
        ensureAudioContext();
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true, passive: true });
    window.addEventListener('keydown', handleUnlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => {});
      }
      audioCtxRef.current = null;
    };
  }, [ensureAudioContext]);

  const showNewOrderNotice = useCallback((text: string) => {
    setNewOrderNotice(text);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setNewOrderNotice(null);
      noticeTimerRef.current = null;
    }, 6500);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const fetchOrders = useCallback(
    async (options?: { manual?: boolean }) => {
      const manual = Boolean(options?.manual);
      if (!manual && inFlightRef.current) return;

      if (manual && activeControllerRef.current) {
        activeControllerRef.current.abort();
      }

      const controller = new AbortController();
      activeControllerRef.current = controller;
      inFlightRef.current = true;
      if (manual) setRefreshing(true);

      try {
        const res = await api.listAllPickupOrders(controller.signal);
        if (controller.signal.aborted) return;

        setOrders(res.orders);
        setCounts(res.counts);
        setLastSyncedAt(new Date());
        setPollError(null);
        setInitialLoading(false);

        const batchMaxSeq = res.orders.reduce(
          (max, item) => (item.ticketSeq > max ? item.ticketSeq : max),
          0
        );

        if (maxSeenSeqRef.current === null) {
          // Initialize baseline on first load so existing orders do not chime on page open
          maxSeenSeqRef.current = batchMaxSeq;
        } else {
          const prevMax = maxSeenSeqRef.current;
          const freshPending = res.orders.filter(
            (item) => item.status === 'pending' && item.ticketSeq > prevMax
          );
          if (batchMaxSeq > prevMax) {
            maxSeenSeqRef.current = batchMaxSeq;
          }
          if (freshPending.length > 0) {
            if (!mutedRef.current) {
              playOrderChime(false);
            }
            const codes = freshPending.map((item) => item.ticketCode).join('、');
            showNewOrderNotice(`新取料单到达：${codes}`);
          }
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        setPollError(getErrorMessage(err, '拉取取料单失败，将在 2 秒后自动重试'));
        setInitialLoading(false);
      } finally {
        if (activeControllerRef.current === controller) {
          activeControllerRef.current = null;
          inFlightRef.current = false;
        }
        if (manual) {
          setRefreshing(false);
        }
      }
    },
    [playOrderChime, showNewOrderNotice]
  );

  // Initial fetch + 2-second auto-polling
  useEffect(() => {
    void fetchOrders({ manual: true });
    const timer = window.setInterval(() => {
      void fetchOrders();
    }, POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      if (activeControllerRef.current) {
        activeControllerRef.current.abort();
        activeControllerRef.current = null;
      }
      inFlightRef.current = false;
    };
  }, [fetchOrders]);

  const handleToggleMute = () => {
    haptic('selection');
    const nextMuted = !muted;
    setMuted(nextMuted);
    mutedRef.current = nextMuted;
    try {
      localStorage.setItem(MUTE_STORAGE_KEY, nextMuted ? '1' : '0');
    } catch {
      // Ignore storage failures
    }
    if (!nextMuted) {
      ensureAudioContext();
      playOrderChime(true);
    }
  };

  const handleManualRefresh = () => {
    haptic('light');
    if (!mutedRef.current) {
      ensureAudioContext();
    }
    void fetchOrders({ manual: true });
  };

  const handleOrderAction = async (
    order: PickupOrder,
    action: PickupOrderAction,
    note?: string
  ) => {
    if (updatingByOrder[order.id]) return;

    if (!mutedRef.current) {
      ensureAudioContext();
    }
    haptic(
      action === 'ready' || action === 'picked_up'
        ? 'success'
        : action === 'fallback'
          ? 'warning'
          : 'light'
    );

    setUpdatingByOrder((prev) => ({ ...prev, [order.id]: action }));
    setOrderErrors((prev) => ({ ...prev, [order.id]: undefined }));

    try {
      const { order: updated } = await api.updatePickupOrderStatus(order.id, action, note);
      setOrders((prev) => {
        const next = prev.map((item) => (item.id === updated.id ? updated : item));
        setCounts(computeCounts(next));
        return next;
      });
      void fetchOrders();
    } catch (err) {
      setOrderErrors((prev) => ({
        ...prev,
        [order.id]: getErrorMessage(err, '状态更新失败，请稍后重试'),
      }));
    } finally {
      setUpdatingByOrder((prev) => ({ ...prev, [order.id]: undefined }));
    }
  };

  const activeCount = counts.pending + counts.inProgress + counts.ready;

  const visibleOrders = useMemo(() => {
    const filtered =
      filter === 'active'
        ? orders.filter((item) => item.status !== 'picked_up')
        : orders;

    return [...filtered].sort((a, b) => {
      const rankDiff = STATUS_SORT_PRIORITY[a.status] - STATUS_SORT_PRIORITY[b.status];
      if (rankDiff !== 0) return rankDiff;
      return b.ticketSeq - a.ticketSeq;
    });
  }, [orders, filter]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-5 space-y-4">
      {/* Top Bar + KPI Summary + Workflow Hint */}
      <section className="studio-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-[#382A22] tracking-tight">
              果壳碰碰 · 机械臂取料台
            </h1>
            <p className="text-xs sm:text-[13px] text-[#7A685B] mt-0.5">
              展位双屏工作台 · 实时接收手机端定制取料单
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Auto-Polling Badge */}
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium tabular-nums ${
                pollError
                  ? 'bg-[#FDF2F0] border-[#E5B8B0] text-[#9E3D2E]'
                  : 'bg-[#FAF7F2] border-[#E8E1D6] text-[#382A22]'
              }`}
              title="每 2 秒自动同步最新订单"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  pollError ? 'bg-[#B84A39]' : 'bg-[#4A8276] animate-pulse'
                }`}
              />
              <span>自动刷新 · 2s</span>
              <span className="text-[#8E7B6A] font-mono">
                {formatClockTime(lastSyncedAt)}
              </span>
            </div>

            {/* Sound Mute Toggle */}
            <button
              type="button"
              onClick={handleToggleMute}
              aria-pressed={!muted}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-[13px] font-medium transition-colors whitespace-nowrap ${
                muted
                  ? 'bg-[#FAF7F2] border-[#E8E1D6] text-[#7A685B] hover:border-[#C9BBA8] hover:text-[#382A22]'
                  : 'bg-[#E9F4F0] border-[#4A8276]/45 text-[#225449] hover:bg-[#DDF0E9]'
              }`}
            >
              {muted ? (
                <VolumeX className="w-4 h-4 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" />
              )}
              <span>{muted ? '已静音' : '提示音：开'}</span>
            </button>

            {/* Manual Refresh Button */}
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-[13px] font-medium btn-paper-soft whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>刷新</span>
            </button>
          </div>
        </div>

        {/* 3 Big KPI Pills */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
          <div
            className={`rounded-xl border px-3.5 py-3 flex items-center justify-between gap-2 transition-shadow ${
              counts.pending > 0
                ? 'bg-amber-50 border-amber-400 text-amber-950 shadow-sm ring-1 ring-amber-300/60'
                : 'bg-[#FFFBF2] border-[#EAD9B7] text-[#7A541B]'
            }`}
          >
            <span className="text-xs sm:text-sm font-semibold">待接单</span>
            <span className="text-2xl sm:text-3xl font-mono font-bold tabular-nums leading-none">
              {counts.pending}
            </span>
          </div>

          <div className="rounded-xl border border-[#4A8276]/50 bg-[#EAF4F1] text-[#1E5348] px-3.5 py-3 flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold">取料中</span>
            <span className="text-2xl sm:text-3xl font-mono font-bold tabular-nums leading-none">
              {counts.inProgress}
            </span>
          </div>

          <div className="rounded-xl border border-emerald-500/50 bg-emerald-50 text-emerald-950 px-3.5 py-3 flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-semibold">可领取</span>
            <span className="text-2xl sm:text-3xl font-mono font-bold tabular-nums leading-none">
              {counts.ready}
            </span>
          </div>
        </div>

        {/* Workflow Hint Strip */}
        <div className="rounded-xl bg-[#FAF7F2] border border-[#E8E1D6] px-3.5 py-2.5 text-xs sm:text-[13px] text-[#5B493D] leading-relaxed">
          操作流：点「接单」→ 切到机械臂窗口夹取果壳 → 实物进盘点「已备好」（若抓空点「抓空·转人工备料」保留原号）
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
          <div
            role="tablist"
            aria-label="取料单筛选"
            className="inline-flex items-center p-1 rounded-xl bg-[#EDE6DA] border border-[#DFD5C5]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'active'}
              onClick={() => {
                haptic('selection');
                setFilter('active');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                filter === 'active'
                  ? 'bg-[#382A22] text-[#FAF7F2] shadow-sm'
                  : 'text-[#6A584C] hover:text-[#382A22]'
              }`}
            >
              <span>进行中</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono tabular-nums ${
                  filter === 'active'
                    ? 'bg-white/20 text-[#FAF7F2]'
                    : 'bg-[#E2D8C8] text-[#5C4A3E]'
                }`}
              >
                {activeCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => {
                haptic('selection');
                setFilter('all');
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${
                filter === 'all'
                  ? 'bg-[#382A22] text-[#FAF7F2] shadow-sm'
                  : 'text-[#6A584C] hover:text-[#382A22]'
              }`}
            >
              <span>全部（含已领走）</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono tabular-nums ${
                  filter === 'all'
                    ? 'bg-white/20 text-[#FAF7F2]'
                    : 'bg-[#E2D8C8] text-[#5C4A3E]'
                }`}
              >
                {counts.total}
              </span>
            </button>
          </div>

          {counts.pickedUp > 0 && (
            <span className="text-xs text-[#7D6C5E] tabular-nums">
              已领走 {counts.pickedUp} 单
            </span>
          )}
        </div>
      </section>

      {/* New Order Notification Banner */}
      {newOrderNotice && (
        <div
          role="status"
          className="rounded-xl border-2 border-amber-400 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-950 flex items-center justify-between gap-3 shadow-sm"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Bell className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="truncate">{newOrderNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNewOrderNotice(null)}
            className="text-xs font-medium text-amber-800 hover:text-amber-950 shrink-0"
          >
            知道了
          </button>
        </div>
      )}

      {/* Global Poll Error Banner */}
      {pollError && (
        <div
          role="alert"
          className="rounded-xl border border-[#E5B8B0] bg-[#FDF2F0] px-4 py-3 text-xs sm:text-sm text-[#9E3D2E] flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="break-words">{pollError}</span>
          </div>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="px-3 py-1 rounded-lg bg-white border border-[#E5B8B0] text-xs font-semibold text-[#9E3D2E] hover:bg-[#FFF8F7] shrink-0"
          >
            立即重试
          </button>
        </div>
      )}

      {/* Order Cards Area */}
      {initialLoading ? (
        <div className="studio-card rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-center">
          <Loader2 className="w-7 h-7 text-[#4A8276] animate-spin" />
          <div className="text-sm font-medium text-[#5C4A3E]">正在连接取料台订单队列...</div>
        </div>
      ) : visibleOrders.length === 0 ? (
        <div className="studio-card rounded-2xl p-10 text-center space-y-3">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#EAF4F1] border border-[#4A8276]/30 flex items-center justify-center text-[#4A8276]">
            <Bot className="w-6 h-6" />
          </div>
          <div className="text-base sm:text-lg font-semibold text-[#382A22]">
            {filter === 'active' ? '当前没有进行中的取料单' : '暂无取料单记录'}
          </div>
          <p className="text-xs sm:text-sm text-[#7A685B] max-w-md mx-auto leading-relaxed">
            手机端提交定制取料后，取料号、机械臂夹取果壳与其余手工配料会在 2 秒内自动显示在这里。
          </p>
          {filter === 'active' && counts.pickedUp > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium btn-paper-soft"
              >
                查看已领走记录（{counts.pickedUp}）
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {visibleOrders.map((order) => {
            const meta = STATUS_META[order.status];
            const busyAction = updatingByOrder[order.id];
            const isBusy = Boolean(busyAction);
            const cardError = orderErrors[order.id];

            return (
              <article
                key={order.id}
                className={`studio-card rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 ${meta.cardAccentClass}`}
              >
                {/* Card Header: Ticket Code + Status Pill + Timestamp */}
                <div className="flex flex-wrap items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="text-3xl sm:text-4xl font-mono font-bold tracking-tight text-[#382A22] tabular-nums leading-none">
                      {order.ticketCode}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs sm:text-[13px] font-bold whitespace-nowrap ${meta.pillClass}`}
                    >
                      <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                      {meta.label}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1 text-xs sm:text-[13px] font-mono text-[#766457] tabular-nums pt-1">
                    <Clock className="w-3.5 h-3.5 text-[#948173]" />
                    <span>{formatClockTime(order.createdAt)}</span>
                  </div>
                </div>

                {/* Customer / Doll Name + MBTI Persona */}
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold text-[#382A22] text-[15px]">
                    {order.customerName || '现场定制角色'}
                  </span>
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-[#EFE8DC] border border-[#E0D6C6] text-xs font-semibold text-[#554438]">
                    {order.personaMbti} · {order.personaName}
                  </span>
                </div>

                {/* Prominent Box 1 — 机械臂夹取果壳 */}
                <div
                  className={`rounded-xl border-2 p-3.5 sm:p-4 space-y-2 ${
                    order.status === 'picked_up'
                      ? 'border-[#B9CCC6] bg-[#F1F6F4]'
                      : 'border-[#4A8276] bg-[#E9F5F1]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#245C50]">
                      <Bot className="w-4 h-4 shrink-0" />
                      <span>机械臂夹取果壳</span>
                    </span>
                    {order.status === 'manual_fallback' && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-[11px] font-semibold text-amber-900">
                        <Hand className="w-3 h-3" />
                        改由人工补齐
                      </span>
                    )}
                  </div>

                  <div className="text-xl sm:text-2xl font-bold text-[#1A3B34] leading-snug break-words">
                    {order.robotShellLabel}
                  </div>

                  <div className="inline-flex items-center rounded-lg bg-white/85 border border-[#4A8276]/35 px-2.5 py-1 text-sm sm:text-[15px] font-semibold text-[#23564B]">
                    {order.robotShellQty}
                  </div>
                </div>

                {/* Box 2 — 其余手工配料 */}
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E8E1D6] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#6A584C]">
                      <Package className="w-4 h-4 text-[#857264] shrink-0" />
                      <span>其余手工配料</span>
                    </span>
                    <span className="text-[11px] font-mono text-[#8A786A] tabular-nums">
                      共 {order.manualItems.length} 项
                    </span>
                  </div>

                  {order.manualItems.length > 0 ? (
                    <ul className="divide-y divide-[#EDE6DA]">
                      {order.manualItems.map((item, idx) => (
                        <li
                          key={`${item.id}-${idx}`}
                          className="py-2 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span className="font-semibold text-sm sm:text-[15px] text-[#382A22]">
                              {item.label}
                            </span>
                            {item.part && (
                              <span className="px-1.5 py-0.5 rounded bg-[#EFE8DC] text-[11px] font-medium text-[#6B594C]">
                                {item.part}
                              </span>
                            )}
                            {item.badge && (
                              <span className="px-2 py-0.5 rounded-md bg-[#F9F1E2] border border-[#E3CFA9] text-xs font-medium text-[#7A511D]">
                                {item.badge}
                              </span>
                            )}
                          </div>
                          <span className="text-xs sm:text-sm font-medium text-[#5B493D] whitespace-nowrap">
                            {item.amountText}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-xs sm:text-sm text-[#857466] space-y-1">
                      <p>无其余手工配料</p>
                      {(order.hairColorLabel || order.fabricChoiceLabel) && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {order.hairColorLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-[#F9F1E2] border border-[#E3CFA9] text-xs text-[#7A511D]">
                              发色：{order.hairColorLabel}
                            </span>
                          )}
                          {order.fabricChoiceLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-[#F9F1E2] border border-[#E3CFA9] text-xs text-[#7A511D]">
                              面料：{order.fabricChoiceLabel}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Inline Error Banner for this Order */}
                {cardError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#E5B8B0] bg-[#FDF2F0] px-3 py-2 text-xs text-[#9E3D2E] flex items-start gap-2"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="break-words">{cardError}</span>
                  </div>
                )}

                {/* Action Bar by Status */}
                <div className="pt-1 space-y-2.5 mt-auto">
                  {order.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleOrderAction(order, 'accept')}
                        className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm sm:text-[15px] bg-[#4A8276] hover:bg-[#3C6E63] active:scale-[0.99] text-white shadow-sm transition-all disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        {busyAction === 'accept' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Play className="w-4 h-4 fill-current" />
                        )}
                        <span>接单 · 准备夹取</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleOrderAction(order, 'fallback', '直接转人工备料，保留原号')
                        }
                        className="min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm bg-[#FAF7F2] hover:bg-[#F1E9DC] border border-[#D8CBB8] text-[#5C493C] transition-colors disabled:opacity-55 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        {busyAction === 'fallback' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Hand className="w-3.5 h-3.5" />
                        )}
                        <span>直接转人工备料</span>
                      </button>
                    </div>
                  )}

                  {order.status === 'accepted' && (
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleOrderAction(order, 'ready')}
                        className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm sm:text-[15px] bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white shadow-sm transition-all disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        {busyAction === 'ready' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>实物进盘 · 已备好</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleOrderAction(
                            order,
                            'fallback',
                            '机械臂抓空，请人工补齐果壳与配料'
                          )
                        }
                        className="min-h-[48px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl font-semibold text-xs sm:text-sm bg-amber-100 hover:bg-amber-200/80 border border-amber-400 text-amber-950 transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        {busyAction === 'fallback' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                        )}
                        <span>抓空 · 转人工备料（保留原号）</span>
                      </button>
                    </div>
                  )}

                  {order.status === 'manual_fallback' && (
                    <>
                      <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-amber-950 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <span>
                          已保留原号 {order.ticketCode}：
                          {order.fallbackReason || '机械臂抓空，请人工补齐果壳与配料'}
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleOrderAction(order, 'ready')}
                        className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm sm:text-[15px] bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white shadow-sm transition-all disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        {busyAction === 'ready' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>人工已备好 · 通知可领取</span>
                      </button>
                    </>
                  )}

                  {order.status === 'ready' && (
                    <>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-300 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>手机端已亮「可领取」，等待评委领取</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleOrderAction(order, 'picked_up')}
                          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl font-bold text-sm border-2 border-[#382A22]/80 bg-white hover:bg-[#FAF7F2] text-[#382A22] transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                        >
                          {busyAction === 'picked_up' && (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          )}
                          <span>确认已领走</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleOrderAction(order, 'reopen')}
                          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium text-[#7A685B] hover:text-[#382A22] hover:bg-[#EDE6DA] transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                        >
                          {busyAction === 'reopen' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          <span>退回取料中</span>
                        </button>
                      </div>
                    </>
                  )}

                  {order.status === 'picked_up' && (
                    <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E8E1D6]">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#EDE7DD] text-xs font-medium text-[#766558]">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#8D7B6D]" />
                        <span>
                          已领走
                          {order.pickedUpAt ? ` · ${formatClockTime(order.pickedUpAt)}` : ''}
                        </span>
                      </span>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleOrderAction(order, 'reopen')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#7A685B] hover:text-[#382A22] hover:bg-[#EDE6DA] transition-colors disabled:opacity-55 disabled:cursor-not-allowed"
                      >
                        {busyAction === 'reopen' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>重新打开</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
