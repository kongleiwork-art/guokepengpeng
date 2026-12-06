import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Radio } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { haptic } from '../lib/haptics';
import { normalizePendingNfcAlias } from '../lib/pendingNfc';

export function NfcRedirectPage() {
  const { alias = '' } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await api.resolveNfcAlias(alias);
        if (!active) return;
        haptic('success');
        navigate(`/d/${encodeURIComponent(res.dollId)}/chat?entry=nfc&alias=${encodeURIComponent(res.alias)}`, {
          replace: true,
        });
      } catch (err) {
        if (!active) return;
        const cleanAlias = normalizePendingNfcAlias(alias);
        if (err instanceof ApiError && err.status === 404 && cleanAlias) {
          navigate(`/activate/${encodeURIComponent(cleanAlias)}`, { replace: true });
          return;
        }
        setError(err instanceof Error ? err.message : '未找到该 NFC 标签对应的果壳娃娃');
      }
    })();
    return () => {
      active = false;
    };
  }, [alias, navigate]);

  if (error) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-12">
        <div className="studio-card rounded-[10px] p-6 space-y-4 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#FDF2F0] border border-[#E5B8B0] flex items-center justify-center text-[#B84A39]">
            <Radio className="w-5 h-5" />
          </div>
          <h1 className="font-editorial text-xl font-semibold text-[#382A22]">
            NFC 标签暂未绑定娃娃
          </h1>
          <p className="text-xs text-[#6E5C50] leading-relaxed">{error}</p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link to="/plaza?tab=resident" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium btn-ink-tinted">
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>去图鉴看示例娃</span>
            </Link>
            <Link to="/me" className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium btn-paper-soft">
              <span>查看我的娃娃</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[460px] mx-auto px-4 py-16 text-center space-y-3">
      <div className="w-12 h-12 mx-auto rounded-full bg-white/10 border border-[#DFD7C8]/35 flex items-center justify-center text-[#E5B869] animate-pulse">
        <Radio className="w-5 h-5" />
      </div>
      <p className="font-editorial text-base font-semibold text-[#F6F1E7]">正在唤醒果壳娃娃…</p>
      <p className="text-xs font-mono text-[#D5E2D4]">NFC · {alias}</p>
    </div>
  );
}
