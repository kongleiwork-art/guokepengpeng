import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { BookOpen, Radio, Sparkles } from 'lucide-react';
import { api } from '../lib/api';
import { haptic } from '../lib/haptics';
import { normalizePendingNfcAlias, setPendingNfcAlias } from '../lib/pendingNfc';
import { AcornCraftEmblem } from '../components/ScrapbookPrimitives';

export function NfcActivatePage() {
  const { alias = '' } = useParams();
  const navigate = useNavigate();
  const cleanAlias = normalizePendingNfcAlias(alias);
  const [checking, setChecking] = useState(Boolean(cleanAlias));

  useEffect(() => {
    if (!cleanAlias) return;
    let active = true;
    (async () => {
      try {
        const res = await api.resolveNfcAlias(cleanAlias);
        if (!active) return;
        haptic('success');
        navigate(
          `/d/${encodeURIComponent(res.dollId)}/chat?entry=nfc&alias=${encodeURIComponent(res.alias)}`,
          { replace: true },
        );
      } catch {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [cleanAlias, navigate]);

  if (!cleanAlias) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-12">
        <div className="studio-card rounded-[16px] p-6 space-y-4 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#FDF2F0] border border-[#E5B8B0] flex items-center justify-center text-[#B84A39]">
            <Radio className="w-5 h-5" />
          </div>
          <h1 className="font-editorial text-xl font-semibold text-[#382A22]">NFC 标签编号无效</h1>
          <p className="text-xs text-[#6E5C50] leading-relaxed">
            请确认贴纸链接为有效的果壳 NFC 地址，或直接进入定制工坊体验。
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link to="/create" className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-medium btn-capsule-primary">
              <Sparkles className="w-3.5 h-3.5" />
              <span>去定制角色</span>
            </Link>
            <Link to="/plaza" className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium btn-paper-soft">
              <span>逛果壳图鉴</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (checking) {
    return (
      <div className="max-w-[460px] mx-auto px-4 py-16 text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-full bg-white/10 border border-[#DFD7C8]/35 flex items-center justify-center text-[#E5B869] animate-pulse">
          <Radio className="w-5 h-5" />
        </div>
        <p className="font-editorial text-base font-semibold text-[#F6F1E7]">正在感应果壳卡片…</p>
        <p className="text-xs font-mono text-[#D5E2D4]">NFC · {cleanAlias}</p>
      </div>
    );
  }

  const handleStartCustomize = () => {
    haptic('medium');
    setPendingNfcAlias(cleanAlias);
    navigate(`/create?nfcAlias=${encodeURIComponent(cleanAlias)}`);
  };

  return (
    <div className="min-h-[calc(100dvh-70px)] flex items-center justify-center px-4 py-8">
      <motion.section
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        aria-labelledby="nfc-welcome-title"
        className="studio-card w-full max-w-[460px] rounded-[20px] p-6 sm:p-7 space-y-6 text-center"
      >
        <div className="flex flex-col items-center gap-3">
          <div className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#E8EFE3] border border-[#B8CEBA] text-[#356B5F]">
            <motion.span
              animate={{ scale: [1, 1.45, 1], opacity: [0.5, 0, 0.5] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              className="absolute inset-0 rounded-full border border-[#52765D]/50"
            />
            <AcornCraftEmblem size={30} />
          </div>

          <span className="scrapbook-stamp font-mono !text-[#2F5B4F] !border-[#B6CDBE] !bg-[#E5EFE9]">
            NFC · {cleanAlias}
          </span>
        </div>

        <div className="space-y-2">
          <h1
            id="nfc-welcome-title"
            className="font-editorial text-2xl sm:text-[26px] font-semibold tracking-tight text-[#382A22]"
          >
            咔嗒！发现一颗未唤醒的果壳
          </h1>
          <p className="text-sm text-[#6E5C50] leading-relaxed">
            这是一张尚未绑定角色的全新 NFC 卡。为你画一只专属果壳娃娃并起名绑定后，以后每次贴近手机就能直接唤醒它聊天。
          </p>
        </div>

        <ol className="rounded-[12px] border border-[#E4DBCE] bg-[#FBF7EE] px-4 py-3.5 text-left space-y-2 text-xs text-[#54463B]">
          <li className="flex items-center gap-2.5">
            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#4B6B58] font-mono text-[11px] font-semibold text-[#FAF6EE]">
              1
            </span>
            <span>拍照或测人格，挑出专属果壳与手作用料</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#4B6B58] font-mono text-[11px] font-semibold text-[#FAF6EE]">
              2
            </span>
            <span>给成品娃娃起名字，自动锁定绑定到这张 NFC 卡</span>
          </li>
          <li className="flex items-center gap-2.5">
            <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#4B6B58] font-mono text-[11px] font-semibold text-[#FAF6EE]">
              3
            </span>
            <span>此后手机一碰即聊，并可打印现场制作图纸</span>
          </li>
        </ol>

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleStartCustomize}
            className="w-full min-h-12 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold btn-capsule-primary"
          >
            <Sparkles className="w-4 h-4" />
            <span>开始定制并绑定此卡</span>
          </button>

          <Link
            to="/plaza"
            onClick={() => haptic('selection')}
            className="w-full min-h-11 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium btn-paper-soft"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#52715F]" />
            <span>先逛逛 16 型果壳图鉴</span>
          </Link>
        </div>
      </motion.section>
    </div>
  );
}
