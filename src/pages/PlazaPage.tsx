import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  MessageCircle,
  MessageSquare,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { DollSummary, PersonaPublic } from '../lib/types';
import {
  MATERIAL_CATALOG_CATEGORIES,
  MATERIAL_CATALOG_ITEMS,
  type MaterialCatalogCategory,
  type MaterialCatalogItem,
} from '../data/materialCatalog';
import { SafeImage } from '../components/SafeImage';
import { PersonaChatDialog } from '../components/PersonaChatDialog';
import {
  getCardTilt,
  getMbtiGroup,
  GROUP_BADGE_STYLE,
  ScrapbookPaperStack,
  ScrapbookPhotoDecor,
  WoodButtonIcon,
} from '../components/ScrapbookPrimitives';
import { haptic } from '../lib/haptics';

type CodexMode = 'personas' | 'materials' | 'resident';
type GroupFilter = 'ALL' | 'NF' | 'NT' | 'SJ' | 'SP';
type MaterialArtMode = 'color' | 'lineart';

function parseCodexTab(raw: string | null): CodexMode {
  if (raw === 'materials') return 'materials';
  if (raw === 'resident') return 'resident';
  return 'personas';
}

const trialActionClass = 'inline-flex min-h-11 items-center justify-center gap-1.5 px-3 text-xs font-medium btn-paper-soft whitespace-nowrap';

const GROUP_META: Array<{
  key: GroupFilter;
  label: string;
  subtitle: string;
}> = [
  { key: 'ALL', label: '全部 16 型', subtitle: '完整果壳人格标本谱' },
  { key: 'NF', label: 'NF 理想', subtitle: '温柔疗愈与灵感共鸣' },
  { key: 'NT', label: 'NT 理性', subtitle: '洞见系统与思辨火花' },
  { key: 'SJ', label: 'SJ 守护', subtitle: '井然秩序与踏实陪伴' },
  { key: 'SP', label: 'SP 探索', subtitle: '热忱行动与即兴感知' },
];

const EASE_STUDIO = [0.22, 1, 0.36, 1] as const;

const CATEGORY_BY_ID = new Map<string, MaterialCatalogCategory>(
  MATERIAL_CATALOG_CATEGORIES.map((c) => [c.id, c])
);

const PENDING_MATERIAL_COUNT = MATERIAL_CATALOG_ITEMS.filter((i) => i.status === 'pending').length;

function ScrapbookPendingPhoto({ mbti, name }: { mbti: string; name: string }) {
  return (
    <div
      className="w-full h-full scrapbook-placeholder-stage flex flex-col items-center justify-center p-6 text-center select-none"
      role="img"
      aria-label={`${mbti} ${name} 标本待拍摄`}
    >
      <svg
        width="44"
        height="44"
        viewBox="0 0 36 36"
        fill="none"
        aria-hidden="true"
        className="mb-2.5 text-[#8E7762] opacity-75"
      >
        <path d="M18 4.8V7.6" stroke="#A67642" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M10 13.5C10 9.8 13.6 7.6 18 7.6C22.4 7.6 26 9.8 26 13.5H10Z"
          fill="#C7A67B"
          fillOpacity="0.22"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path
          d="M11 13.8C11 20.8 13.8 26.8 18 29.4C22.2 26.8 25 20.8 25 13.8"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="15.2" cy="19.2" r="1.15" fill="currentColor" />
        <circle cx="20.8" cy="19.2" r="1.15" fill="currentColor" />
        <path
          d="M16.6 22.1C17.4 22.8 18.6 22.8 19.4 22.1"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-mono text-[11px] font-semibold tracking-[0.14em] text-[#7D6856]">
        {mbti}
      </span>
      <span className="mt-1 text-[11px] text-[#8E7C6E]">手作标本拍摄中 · 待生成</span>
    </div>
  );
}

function ScrapbookGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7"
      role="status"
      aria-label="正在翻开 16 型果壳人格图鉴"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          style={{ '--card-tilt': getCardTilt(i) } as CSSProperties}
          className="scrapbook-card-messy p-4 flex flex-col gap-3"
        >
          <ScrapbookPaperStack variant={i} />
          <div className="relative z-10 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="wc-line h-3 w-14" />
              <div className="wc-line h-5 w-16 rounded" />
            </div>
            <div className="scrapbook-photo-print">
              <div className="aspect-square w-full wc-wash" />
            </div>
            <div className="space-y-2 pt-0.5">
              <div className="flex items-center justify-between gap-2">
                <div className="wc-line h-5 w-24" />
                <div className="wc-line h-4 w-16 rounded" />
              </div>
              <div className="wc-line h-3 w-full" />
              <div className="wc-line h-3 w-3/4" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function MaterialStatusStamp({ item }: { item: MaterialCatalogItem }) {
  if (item.status === 'pending') {
    return (
      <span className="scrapbook-stamp shrink-0 font-mono !text-[#8C5B32] !border-[#CFA87E] !bg-[#FAF0E2]">
        {item.statusLabel || '图稿待核'}
      </span>
    );
  }
  if (item.status === 'reference') {
    return (
      <span className="scrapbook-stamp shrink-0 font-mono !text-[#2F5B4F] !border-[#B6CDBE] !bg-[#E5EFE9]">
        成品参考
      </span>
    );
  }
  return <span className="scrapbook-stamp shrink-0 font-mono">{item.statusLabel || item.subcategory}</span>;
}

export function PlazaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [codexMode, setCodexMode] = useState<CodexMode>(() => parseCodexTab(searchParams.get('tab')));

  // Material codex state
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [hidePending, setHidePending] = useState(false);
  const [materialArtMode, setMaterialArtMode] = useState<MaterialArtMode>('color');
  const [activeMaterialCode, setActiveMaterialCode] = useState<string | null>(null);

  // Persona codex state
  const [personas, setPersonas] = useState<PersonaPublic[]>([]);
  const [demoDolls, setDemoDolls] = useState<DollSummary[]>([]);
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('ALL');
  const [loading, setLoading] = useState(true);
  const [trial, setTrial] = useState<{ persona: PersonaPublic; open: boolean } | null>(null);

  useEffect(() => {
    setCodexMode(parseCodexTab(searchParams.get('tab')));
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await api.initSession();
        const [pList, dList] = await Promise.all([api.listPersonas(), api.listDolls()]);
        if (!active) return;
        setPersonas(pList);
        setDemoDolls(dList.filter((d) => d.kind === 'demo'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const switchCodexMode = (mode: CodexMode) => {
    if (mode === codexMode) return;
    haptic('selection');
    setCodexMode(mode);
    const next = new URLSearchParams(searchParams);
    if (mode === 'personas') {
      next.delete('tab');
    } else {
      next.set('tab', mode);
    }
    setSearchParams(next, { replace: true });
  };

  // Filtered 57 materials
  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return MATERIAL_CATALOG_ITEMS.filter((item) => {
      if (selectedCategory !== 'ALL' && item.categoryId !== selectedCategory) return false;
      if (hidePending && item.status === 'pending') return false;
      if (!q) return true;
      return (
        item.code.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        (item.oldName ? item.oldName.toLowerCase().includes(q) : false) ||
        item.categoryName.toLowerCase().includes(q) ||
        item.subcategory.toLowerCase().includes(q) ||
        item.partUsage.toLowerCase().includes(q) ||
        item.storageSlot.toLowerCase().includes(q) ||
        item.usage.toLowerCase().includes(q)
      );
    });
  }, [selectedCategory, searchQuery, hidePending]);

  const activeMaterialIndex = useMemo(
    () =>
      activeMaterialCode
        ? filteredMaterials.findIndex((item) => item.code === activeMaterialCode)
        : -1,
    [filteredMaterials, activeMaterialCode]
  );

  const activeMaterial =
    activeMaterialIndex >= 0 ? filteredMaterials[activeMaterialIndex] : null;

  // Keyboard navigation in lightbox
  useEffect(() => {
    if (activeMaterialIndex < 0 || !activeMaterial) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMaterialCode(null);
      } else if (e.key === 'ArrowLeft' && activeMaterialIndex > 0) {
        setActiveMaterialCode(filteredMaterials[activeMaterialIndex - 1].code);
      } else if (
        e.key === 'ArrowRight' &&
        activeMaterialIndex < filteredMaterials.length - 1
      ) {
        setActiveMaterialCode(filteredMaterials[activeMaterialIndex + 1].code);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMaterialIndex, activeMaterial, filteredMaterials]);

  // Personas derived data
  const demoDollByPersonaId = useMemo(() => {
    const map = new Map<string, DollSummary>();
    for (const d of demoDolls) {
      map.set(d.persona.id, d);
    }
    return map;
  }, [demoDolls]);

  const catalogNumberById = useMemo(() => {
    const map = new Map<string, number>();
    personas.forEach((p, idx) => {
      map.set(p.id, idx + 1);
    });
    return map;
  }, [personas]);

  const filteredPersonas = useMemo(() => {
    if (groupFilter === 'ALL') return personas;
    return personas.filter((p) => p.mbtiGroup === groupFilter);
  }, [personas, groupFilter]);

  const activeGroupInfo = GROUP_META.find((g) => g.key === groupFilter) ?? GROUP_META[0];
  const activeCategoryObj =
    selectedCategory === 'ALL' ? null : CATEGORY_BY_ID.get(selectedCategory) ?? null;

  const activeCatMeta = activeMaterial ? CATEGORY_BY_ID.get(activeMaterial.categoryId) : null;

  return (
    <div className="max-w-[1160px] mx-auto px-3.5 sm:px-8 py-4 sm:py-7 space-y-5 sm:space-y-6">
      {/* Museum Header + Mode Switcher on Indigo Denim Canvas */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-dashed border-[#DFD7C8]/30 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-atelier-num italic tracking-[0.08em] text-[#D5E2D4]">
            <span>
              {codexMode === 'materials'
                ? 'Botanical Craft Specimen Index · 57 Materials · Color & Lineart'
                : codexMode === 'resident'
                ? 'Workshop Resident Dolls · Live Chat Ready'
                : 'Botanical Persona Index · 16 Types'}
            </span>
          </div>
          <h1 className="font-editorial text-2xl sm:text-[28px] font-semibold tracking-tight text-[#F8F4EC]">
            {codexMode === 'materials'
              ? '果壳手作材料图鉴'
              : codexMode === 'resident'
              ? '工坊常驻典藏娃娃'
              : '16 型果壳人格图鉴'}
          </h1>
          <p className="text-xs sm:text-[13px] text-[#E0EAE0] max-w-2xl">
            {codexMode === 'materials'
              ? activeCategoryObj
                ? `${activeCategoryObj.name} · ${activeCategoryObj.description}`
                : '收录 6 大类共 57 款现场在库实材（支持彩色图与黑白线稿切换、部位用途与收纳架格位）· 轻点卡片可放大查看。'
              : codexMode === 'resident'
              ? '4 只可直接对话的工坊示例手作娃娃 · 点开即可查看档案或轻聊几句。'
              : `${activeGroupInfo.subtitle} · 每个角色都可以先试聊，也可以用来定制娃娃。`}
          </p>
        </div>

        {/* Handmade Cotton-Paper Segmented Mode Switcher */}
        <div
          role="tablist"
          aria-label="图鉴视角切换"
          className="ios-segmented grid grid-cols-3 min-w-[270px] sm:min-w-[360px] shrink-0 self-start md:self-auto"
        >
          {(
            [
              { key: 'personas' as const, label: `16 人格 (${personas.length || 16})` },
              { key: 'materials' as const, label: `材料 (${MATERIAL_CATALOG_ITEMS.length})` },
              { key: 'resident' as const, label: `示例娃 (${demoDolls.length || 4})` },
            ] as const
          ).map((tab) => {
            const active = codexMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchCodexMode(tab.key)}
                className={`relative py-2 px-3 text-[12px] font-medium rounded-[10px] transition-colors whitespace-nowrap ${
                  active ? 'text-[#382A22]' : 'text-[#7D6C5F] hover:text-[#382A22]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="plaza-codex-tab-thumb"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 ios-segmented-thumb"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {codexMode === 'materials' ? (
        <div className="space-y-4 sm:space-y-5">
          {/* 11-Category Filter Chips */}
          <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              onClick={() => {
                haptic('selection');
                setSelectedCategory('ALL');
              }}
              className={`px-3 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition-colors ${
                selectedCategory === 'ALL'
                  ? 'bg-[#F6F0E3] text-[#2F251D] border border-[#F6F0E3] shadow-sm'
                  : 'bg-white/8 border border-[#DFD7C8]/28 text-[#E8F0E5] hover:bg-white/14 hover:text-white'
              }`}
            >
              全部 ({MATERIAL_CATALOG_ITEMS.length})
            </button>
            {MATERIAL_CATALOG_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    haptic('selection');
                    setSelectedCategory(cat.id);
                  }}
                  className={`px-3 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#F6F0E3] text-[#2F251D] border border-[#F6F0E3] shadow-sm'
                      : 'bg-white/8 border border-[#DFD7C8]/28 text-[#E8F0E5] hover:bg-white/14 hover:text-white'
                  }`}
                >
                  {cat.shortName} ({cat.count})
                </button>
              );
            })}
          </div>

          {/* Search & Status Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-3.5 h-3.5 text-[#D5E2D4] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜编号（如 A09、M13）、材料名、部位或格位…"
                aria-label="搜索材料图鉴"
                className="w-full pl-8 pr-8 py-2 text-xs bg-white/8 border border-[#DFD7C8]/28 rounded-[8px] text-[#F8F4EC] placeholder:text-[#D5E2D4] focus:outline-none focus:bg-white/12 focus:border-[#F6F0E3]/60 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="清空搜索"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#D5E2D4] hover:text-white p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
              <div
                role="group"
                aria-label="图鉴视觉切换"
                className="inline-flex rounded-[7px] bg-white/8 border border-[#DFD7C8]/28 p-0.5 shrink-0"
              >
                {(
                  [
                    { key: 'color' as const, label: '彩色图' },
                    { key: 'lineart' as const, label: '黑白线稿' },
                  ] as const
                ).map((modeOpt) => {
                  const active = materialArtMode === modeOpt.key;
                  return (
                    <button
                      key={modeOpt.key}
                      type="button"
                      onClick={() => {
                        haptic('selection');
                        setMaterialArtMode(modeOpt.key);
                      }}
                      className={`px-2.5 py-1 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap ${
                        active ? 'bg-[#F6F0E3] text-[#2F251D] shadow-xs' : 'text-[#E8F0E5] hover:text-white'
                      }`}
                    >
                      {modeOpt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  haptic('selection');
                  setHidePending((v) => !v);
                }}
                aria-pressed={hidePending}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition-colors ${
                  hidePending
                    ? 'bg-[#F6F0E3] text-[#2F251D] border border-[#F6F0E3] shadow-sm'
                    : 'bg-white/8 border border-[#DFD7C8]/28 text-[#E8F0E5] hover:bg-white/14 hover:text-white'
                }`}
              >
                {hidePending ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                <span>{hidePending ? '已隐藏待核' : `隐藏待核 (${PENDING_MATERIAL_COUNT})`}</span>
              </button>

              <span className="text-xs font-mono tabular-nums text-[#E0EAE0] whitespace-nowrap">
                当前 {filteredMaterials.length} 款
              </span>
            </div>
          </div>

          {filteredMaterials.length === 0 ? (
            <div className="studio-card rounded-[12px] p-8 text-center space-y-3">
              <p className="font-editorial text-lg font-semibold text-[#382A22]">
                没有找到匹配的标本图卡
              </p>
              <p className="text-xs text-[#6B5A4C]">
                可以换个关键词、切换分类，或取消「隐藏待核」筛选。
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setSearchQuery('');
                  setHidePending(false);
                }}
                className="btn-paper-soft px-4 py-1.5 text-xs font-medium"
              >
                重置全部筛选
              </button>
            </div>
          ) : (
            /* Compact Flat-Tile Grid for Sharp Small Thumbnails */
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 gap-2.5 sm:gap-3">
              {filteredMaterials.map((item) => {
                const cat = CATEGORY_BY_ID.get(item.categoryId);

                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => {
                      haptic('light');
                      setActiveMaterialCode(item.code);
                    }}
                    aria-label={`查看 ${item.code} ${item.name} 详情`}
                    className="group flex flex-col text-left rounded-[8px] bg-[#F6F0E3] border border-[#DFD4C0]/90 p-1.5 shadow-[0_2px_8px_-3px_rgba(20,36,25,0.36)] hover:-translate-y-0.5 hover:border-[#FAF5EA] hover:shadow-[0_6px_14px_-4px_rgba(20,36,25,0.44)] transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F6F0E3]/80"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-[5px] bg-[#FAF7F1] border border-[#E7DEC9]">
                      <SafeImage
                        src={materialArtMode === 'lineart' ? item.lineartUrl : item.imageUrl}
                        alt={`${item.code} ${item.name}`}
                        loading="lazy"
                        className={
                          item.fit === 'cover'
                            ? 'w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]'
                            : 'w-full h-full object-contain p-1 transition-transform duration-300 group-hover:scale-[1.04]'
                        }
                        fallbackTitle={item.name}
                      />
                      {item.status === 'pending' && (
                        <span className="absolute top-1 right-1 text-[9px] leading-none px-1 py-0.5 rounded bg-[#FAF0E2]/95 text-[#8C5B32] border border-[#CFA87E]/80 font-medium pointer-events-none">
                          待核
                        </span>
                      )}
                      {item.status === 'reference' && (
                        <span className="absolute top-1 right-1 text-[9px] leading-none px-1 py-0.5 rounded bg-[#E5EFE9]/95 text-[#2F5B4F] border border-[#B6CDBE]/80 font-medium pointer-events-none">
                          成品
                        </span>
                      )}
                    </div>

                    <div className="pt-1.5 px-0.5 space-y-0.5 w-full min-w-0">
                      <div className="text-[11.5px] sm:text-[12px] font-medium text-[#342920] truncate leading-tight">
                        {item.name}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[9.5px] text-[#8B7A6B] shrink-0">
                          {item.code}
                        </span>
                        {item.inWorkshopKit ? (
                          <span className="text-[9.5px] font-medium text-[#3B5847] truncate">
                            在库
                          </span>
                        ) : (
                          <span className="text-[9.5px] text-[#9A897A] truncate">
                            {cat?.shortName || item.categoryName}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : codexMode === 'resident' ? (
        loading ? (
          <ScrapbookGridSkeleton count={4} />
        ) : (
          <section
            aria-label="工坊常驻典藏娃娃"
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
                  transition={{ duration: 0.3, delay: idx * 0.04, ease: EASE_STUDIO }}
                  style={{ '--card-tilt': getCardTilt(idx) } as CSSProperties}
                  className="group scrapbook-card-messy p-3.5 flex flex-col"
                >
                  <ScrapbookPaperStack variant={idx} group={groupKey} />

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
                      state={{ fromCodex: true }}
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

                    <div className="px-0.5 flex-1 flex flex-col justify-between gap-2">
                      <Link
                        to={`/d/${doll.id}`}
                        state={{ fromCodex: true }}
                        onClick={() => haptic('selection')}
                        className="min-w-0 block focus-visible:outline-none space-y-1"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <h2 className="font-editorial text-[16.5px] font-semibold text-[#382A22] truncate group-hover:text-[#3B5847] transition-colors">
                            {doll.name}
                          </h2>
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
                          state={{ fromCodex: true }}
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
          </section>
        )
      ) : (
        <div className="space-y-4 sm:space-y-5">
          {/* 4-Group MBTI Segmented Filter */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {GROUP_META.map((g) => {
              const active = groupFilter === g.key;
              return (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => {
                    haptic('selection');
                    setGroupFilter(g.key);
                  }}
                  className={`relative px-3 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#F6F0E3] text-[#2F251D] border border-[#F6F0E3] shadow-sm'
                      : 'bg-white/8 border border-[#DFD7C8]/28 text-[#E8F0E5] hover:bg-white/14 hover:text-white'
                  }`}
                >
                  {g.label}
                </button>
              );
            })}
          </div>

          {loading ? (
            <ScrapbookGridSkeleton count={6} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {filteredPersonas.map((persona, index) => {
                const demoDoll = demoDollByPersonaId.get(persona.id);
                const groupKey = persona.mbtiGroup || 'NF';
                const badgeClass = GROUP_BADGE_STYLE[groupKey] || GROUP_BADGE_STYLE.NF;
                const catalogNum = catalogNumberById.get(persona.id) ?? index + 1;
                const catalogCode = `NO.${String(catalogNum).padStart(2, '0')}`;
                const photoUrl = persona.imageUrl || demoDoll?.avatarUrl || '';

                return (
                  <motion.article
                    key={persona.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.28,
                      delay: Math.min(index * 0.03, 0.28),
                      ease: EASE_STUDIO,
                    }}
                    style={{ '--card-tilt': getCardTilt(index) } as CSSProperties}
                    className="group scrapbook-card-messy p-4 sm:p-4.5 flex flex-col"
                  >
                    <ScrapbookPaperStack variant={catalogNum - 1} group={groupKey} />

                    <div className="relative z-10 flex flex-col justify-between gap-3 flex-1">
                      {/* Top Catalogue Bar: NO.xx + MBTI Linen Tag + Wood Button */}
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-[#7D6C5F]">
                          {catalogCode}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[11px] font-mono font-semibold tracking-wider ${badgeClass}`}
                          >
                            {persona.mbti}
                          </span>
                          <WoodButtonIcon />
                        </div>
                      </div>

                      {/* Middle 1:1 Polaroid Photo Print with Washi Tape / Paperclip / Kraft Corners */}
                      <div className="scrapbook-photo-print">
                        <ScrapbookPhotoDecor variant={catalogNum - 1} />
                        <div className="relative aspect-square w-full overflow-hidden bg-white">
                          {photoUrl ? (
                            <SafeImage
                              src={photoUrl}
                              alt={`${persona.mbti} ${persona.name} 果壳手作娃娃`}
                              className="w-full h-full object-contain p-1.5 transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                              fallbackTitle={`${persona.mbti} · ${persona.name}`}
                            />
                          ) : (
                            <ScrapbookPendingPhoto mbti={persona.mbti} name={persona.name} />
                          )}
                        </div>
                      </div>

                      {/* Below Photo: Editorial Name + Stamp + Concise Summary */}
                      <div className="px-0.5 space-y-1.5 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-editorial text-[19px] sm:text-[20px] font-semibold tracking-tight text-[#382A22] truncate">
                            {persona.name}
                          </h2>
                          <span className="scrapbook-stamp shrink-0 font-mono">
                            {demoDoll ? '常驻典藏' : persona.cognitiveAxis || groupKey}
                          </span>
                        </div>
                        <p className="text-[11.5px] text-[#6B5A4C] leading-relaxed line-clamp-2 min-h-[2.3rem]">
                          {persona.tagline} · {persona.materialHint}
                        </p>
                      </div>

                      {/* Bottom Action Footer */}
                      <div className="pt-2.5 border-t border-dashed border-[#D8CCB7] flex items-center justify-between gap-2">
                        <Link
                          to={`/create?personaId=${encodeURIComponent(persona.id)}`}
                          onClick={() => haptic('light')}
                          className="flex-1 inline-flex min-h-11 items-center justify-center gap-1.5 px-3 text-xs font-medium btn-ink-tinted whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#3B5847]" />
                          <span>以此定制</span>
                        </Link>

                        {demoDoll ? (
                          <Link
                            to={`/d/${demoDoll.id}/chat`}
                            onClick={() => haptic('selection')}
                            aria-label={`与${persona.name}试聊`}
                            className={trialActionClass}
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#4B6B58]" aria-hidden="true" />
                            <span>试聊</span>
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              haptic('selection');
                              setTrial({ persona, open: true });
                            }}
                            aria-haspopup="dialog"
                            aria-label={`与${persona.name}试聊`}
                            className={trialActionClass}
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#4B6B58]" aria-hidden="true" />
                            <span>试聊</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {trial && (
        <PersonaChatDialog
          key={trial.persona.id}
          mode="trial"
          open={trial.open && codexMode === 'personas'}
          persona={trial.persona}
          onClose={() => setTrial({ ...trial, open: false })}
        />
      )}

      {/* Specimen Detail Lightbox Modal */}
      {activeMaterial && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="specimen-modal-title"
          onClick={() => setActiveMaterialCode(null)}
          className="fixed inset-0 z-50 bg-[#18291E]/76 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="studio-card relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-[12px] p-4 sm:p-5 space-y-4"
          >
            {/* Modal Top Bar */}
            <div className="flex items-center justify-between gap-3 border-b border-dashed border-[#D8CCB7] pb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-xs font-semibold tracking-[0.08em] text-[#6B5A4C]">
                  {activeMaterial.code}
                </span>
                <span className="text-[#B8AA96]" aria-hidden="true">
                  /
                </span>
                <span className="text-xs text-[#6B5A4C] truncate">
                  {activeMaterial.categoryName} · {activeMaterial.subcategory}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={activeMaterialIndex <= 0}
                  onClick={() => {
                    if (activeMaterialIndex > 0) {
                      haptic('selection');
                      setActiveMaterialCode(filteredMaterials[activeMaterialIndex - 1].code);
                    }
                  }}
                  aria-label="上一张标本"
                  className="p-1.5 rounded-[7px] border border-[#D8CCB7] bg-white/70 text-[#463B32] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-mono text-[11px] tabular-nums text-[#7D6C5F] px-1">
                  {activeMaterialIndex + 1} / {filteredMaterials.length}
                </span>
                <button
                  type="button"
                  disabled={activeMaterialIndex >= filteredMaterials.length - 1}
                  onClick={() => {
                    if (activeMaterialIndex < filteredMaterials.length - 1) {
                      haptic('selection');
                      setActiveMaterialCode(filteredMaterials[activeMaterialIndex + 1].code);
                    }
                  }}
                  aria-label="下一张标本"
                  className="p-1.5 rounded-[7px] border border-[#D8CCB7] bg-white/70 text-[#463B32] hover:bg-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMaterialCode(null)}
                  aria-label="关闭大图"
                  className="ml-1 p-1.5 rounded-[7px] border border-[#D8CCB7] bg-white/70 text-[#463B32] hover:bg-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Native-Capped Specimen Photo Frame + Color/Lineart Toggle */}
            <div className="bg-[#FAF7F1] rounded-[8px] border border-[#E5DAC4] p-3 flex flex-col items-center justify-center gap-2.5 min-h-[200px]">
              <div
                style={{ width: '100%', maxWidth: `${Math.min(activeMaterial.width, 400)}px` }}
                className="flex items-center justify-center"
              >
                <SafeImage
                  src={materialArtMode === 'lineart' ? activeMaterial.lineartUrl : activeMaterial.imageUrl}
                  alt={`${activeMaterial.code} ${activeMaterial.name} (${materialArtMode === 'lineart' ? '线稿' : '彩色'})`}
                  className="max-h-[320px] w-full h-auto object-contain rounded-[4px]"
                  fallbackTitle={activeMaterial.name}
                />
              </div>

              <div className="inline-flex rounded-[7px] border border-[#DCD0BA] bg-[#F1EADE] p-0.5">
                {(
                  [
                    { key: 'color' as const, label: '彩色参考图' },
                    { key: 'lineart' as const, label: '黑白线稿版' },
                  ] as const
                ).map((modeOpt) => {
                  const active = materialArtMode === modeOpt.key;
                  return (
                    <button
                      key={modeOpt.key}
                      type="button"
                      onClick={() => {
                        haptic('selection');
                        setMaterialArtMode(modeOpt.key);
                      }}
                      className={`px-3 py-1 rounded-[5px] text-xs font-medium transition-colors ${
                        active ? 'bg-white text-[#2F251D] shadow-xs' : 'text-[#6B5A4C] hover:text-[#2F251D]'
                      }`}
                    >
                      {modeOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Specimen Metadata & Usage */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2
                    id="specimen-modal-title"
                    className="font-editorial text-xl sm:text-2xl font-semibold text-[#342920]"
                  >
                    {activeMaterial.name}
                  </h2>
                  {activeCatMeta && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[11px] font-medium ${
                        GROUP_BADGE_STYLE[activeCatMeta.paperGroup] || GROUP_BADGE_STYLE.SJ
                      }`}
                    >
                      {activeCatMeta.shortName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <MaterialStatusStamp item={activeMaterial} />
                  {activeMaterial.inWorkshopKit && (
                    <span className="scrapbook-stamp font-mono !text-[#2F5B4F] !border-[#B6CDBE] !bg-[#E5EFE9]">
                      工坊可定制
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-[8px] border border-[#E2D6C3] bg-[#FBF7EE] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#7D6C5F]">
                  <span>建议部位：{activeMaterial.partUsage}</span>
                  <span className="font-mono text-[#5B4B3E]">格位：{activeMaterial.storageSlot}</span>
                </div>
                <p className="text-sm text-[#342920] leading-relaxed">{activeMaterial.usage}</p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-dashed border-[#D8CCB7]">
                <span className="text-[11px] text-[#7D6C5F] font-mono">
                  {activeMaterial.sourceNote ? `图像来源：${activeMaterial.sourceNote}` : '手工馆藏实物图卡'}
                </span>

                <Link
                  to="/create"
                  onClick={() => haptic('light')}
                  className="btn-capsule-primary inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>去定制工坊搭配</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
