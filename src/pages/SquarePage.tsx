import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Hash,
  HeartHandshake,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import type { DollSummary } from '../lib/types';
import {
  getMbtiMatches,
  loadSquareState,
  saveSquareState,
  SQUARE_NICKNAME_KEY,
  SQUARE_TOPICS,
  ZAKKA_PERSONA_SUMMARIES,
  type SquareCategory,
  type SquareMatchTarget,
  type SquarePost,
} from '../data/squareSeed';
import { SafeImage } from '../components/SafeImage';
import {
  getCardTilt,
  getMbtiGroup,
  GROUP_BADGE_STYLE,
  ScrapbookPaperStack,
  ScrapbookPhotoDecor,
  WoodButtonIcon,
} from '../components/ScrapbookPrimitives';
import { haptic } from '../lib/haptics';

const FEED_TABS: Array<{ key: SquareCategory; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'diary', label: '晒娃日记' },
  { key: 'match', label: '碰友匹配' },
  { key: 'topic', label: '话题打卡' },
];

const QUICK_INSPIRATIONS = [
  '今天带我的果壳娃出门晒太阳啦！',
  '刚做完这只手作配色，求同频搭子碰一碰！',
  '分享一个小材料巧思：加了木纽扣和蕾丝边。',
] as const;

interface ShowcaseCandidate {
  key: string;
  dollName: string;
  mbti: string;
  personaName: string;
  imageUrl: string;
  materialTags: string[];
  demoDollId?: string;
  isPersonal: boolean;
}

function loadSavedNickname(): string {
  if (typeof window === 'undefined') return '手作同好';
  try {
    return window.localStorage.getItem(SQUARE_NICKNAME_KEY) || '手作同好';
  } catch {
    return '手作同好';
  }
}

export function SquarePage() {
  const [squareState, setSquareState] = useState(() => loadSquareState());
  const [dolls, setDolls] = useState<DollSummary[]>([]);

  // Filters
  const [categoryTab, setCategoryTab] = useState<SquareCategory>('all');
  const [activeTopicTag, setActiveTopicTag] = useState<string>('ALL');

  // Match Bar state
  const [selectedMyDollKey, setSelectedMyDollKey] = useState<string>('demo-acorn');
  const [matchRotation, setMatchRotation] = useState(0);
  const [lastGreetedMatch, setLastGreetedMatch] = useState<{
    myDollName: string;
    targetName: string;
    targetMbti: string;
    greeting: string;
  } | null>(null);

  // Comments state
  const [openCommentPostId, setOpenCommentPostId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState('');

  // Composer Modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerAuthor, setComposerAuthor] = useState(() => loadSavedNickname());
  const [composerCategory, setComposerCategory] =
    useState<Exclude<SquareCategory, 'all'>>('diary');
  const [composerTopicTag, setComposerTopicTag] = useState<string>(SQUARE_TOPICS[0].tag);
  const [composerContent, setComposerContent] = useState('');
  const [composerPickKey, setComposerPickKey] = useState<string>('demo-acorn');
  const [showAll16InComposer, setShowAll16InComposer] = useState(false);

  // Load user's dolls + resident demo dolls from API
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await api.initSession();
        const list = await api.listDolls();
        if (!active) return;
        setDolls(list);
        const firstPersonal = list.find((d) => d.kind === 'personal');
        if (firstPersonal) {
          setSelectedMyDollKey(firstPersonal.id);
          setComposerPickKey(firstPersonal.id);
        } else if (list[0]) {
          setSelectedMyDollKey(list[0].id);
          setComposerPickKey(list[0].id);
        }
      } catch {
        // Offline / fallback: 16 Zakka catalog personas remain available
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persist square state on every change
  useEffect(() => {
    saveSquareState(squareState);
  }, [squareState]);

  const { posts, bumpedMatchIds } = squareState;

  // Build ordered showcase candidates (personal dolls first, then resident demo dolls)
  const ownedCandidates = useMemo<ShowcaseCandidate[]>(() => {
    const personal = dolls
      .filter((d) => d.kind === 'personal')
      .map((d) => ({
        key: d.id,
        dollName: d.name,
        mbti: d.persona.mbti,
        personaName: d.persona.name,
        imageUrl: d.avatarUrl,
        materialTags: d.persona.materialHint
          ? d.persona.materialHint.split('、').slice(0, 3)
          : ['天然果壳'],
        isPersonal: true,
      }));
    const demo = dolls
      .filter((d) => d.kind === 'demo')
      .map((d) => ({
        key: d.id,
        dollName: d.name,
        mbti: d.persona.mbti,
        personaName: d.persona.name,
        imageUrl: d.avatarUrl,
        materialTags: d.persona.materialHint
          ? d.persona.materialHint.split('、').slice(0, 3)
          : ['天然果壳'],
        demoDollId: d.id,
        isPersonal: false,
      }));

    if (personal.length + demo.length > 0) {
      return [...personal, ...demo];
    }
    return ZAKKA_PERSONA_SUMMARIES.slice(0, 4).map((p) => ({
      key: p.demoDollId || p.mbti,
      dollName: p.defaultDollName,
      mbti: p.mbti,
      personaName: p.personaName,
      imageUrl: `/assets/personas/zakka_${p.mbti.toLowerCase()}.jpg`,
      materialTags: ['天然果壳', '手缝棉布'],
      demoDollId: p.demoDollId,
      isPersonal: false,
    }));
  }, [dolls]);

  const all16Candidates = useMemo<ShowcaseCandidate[]>(() => {
    return ZAKKA_PERSONA_SUMMARIES.map((p) => ({
      key: `zakka_${p.mbti.toLowerCase()}`,
      dollName: p.defaultDollName,
      mbti: p.mbti,
      personaName: p.personaName,
      imageUrl: `/assets/personas/zakka_${p.mbti.toLowerCase()}.jpg`,
      materialTags: ['天然果壳', '泰迪卷羊毛', '木纽扣'],
      demoDollId: p.demoDollId,
      isPersonal: false,
    }));
  }, []);

  const composerOptions = showAll16InComposer ? all16Candidates : ownedCandidates;

  const selectedMyDoll = useMemo(
    () =>
      ownedCandidates.find((d) => d.key === selectedMyDollKey) || ownedCandidates[0],
    [ownedCandidates, selectedMyDollKey]
  );

  // Build 3 matches and rotate cleanly on "换一批"
  const rawMatches = useMemo(
    () => getMbtiMatches(selectedMyDoll?.mbti || 'ENFP'),
    [selectedMyDoll?.mbti]
  );

  const displayedMatches = useMemo<SquareMatchTarget[]>(() => {
    if (matchRotation === 0) return rawMatches;
    const extraPool = ZAKKA_PERSONA_SUMMARIES.filter(
      (p) => p.mbti !== (selectedMyDoll?.mbti || 'ENFP')
    );
    const start = ((matchRotation - 1) * 3) % Math.max(extraPool.length, 1);
    const picked = [0, 1, 2].map((i) => extraPool[(start + i) % extraPool.length]);
    const labels = ['灵魂同频', '温柔搭子', '灵感碰撞'];
    const scores = [94, 91, 89];
    return picked.map((p, idx) => ({
      id: `match_rot_${selectedMyDoll?.mbti || 'ENFP'}_${p.mbti}_${matchRotation}`,
      mbti: p.mbti,
      dollName: p.defaultDollName,
      personaName: p.personaName,
      label: labels[idx],
      score: scores[idx],
      greeting: `你好呀！我是 ${p.mbti}「${p.defaultDollName}」，很开心在碰碰广场遇见你～`,
      imageUrl: `/assets/personas/zakka_${p.mbti.toLowerCase()}.jpg`,
      demoDollId: p.demoDollId,
    }));
  }, [rawMatches, matchRotation, selectedMyDoll?.mbti]);

  const totalBumps = useMemo(
    () =>
      posts.reduce((sum, p) => sum + p.bumps, 0) + bumpedMatchIds.length,
    [posts, bumpedMatchIds.length]
  );

  const topicCountMap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of posts) {
      counts.set(p.topicTag, (counts.get(p.topicTag) || 0) + 1);
    }
    return counts;
  }, [posts]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      if (categoryTab !== 'all' && p.category !== categoryTab) return false;
      if (activeTopicTag !== 'ALL' && p.topicTag !== activeTopicTag) return false;
      return true;
    });
  }, [posts, categoryTab, activeTopicTag]);

  const activeTopicMeta =
    activeTopicTag === 'ALL'
      ? null
      : SQUARE_TOPICS.find((t) => t.tag === activeTopicTag) || null;

  const handleBumpMatch = (target: SquareMatchTarget) => {
    haptic('medium');
    const already = bumpedMatchIds.includes(target.id);
    if (!already) {
      setSquareState((prev) => ({
        ...prev,
        bumpedMatchIds: [...prev.bumpedMatchIds, target.id],
      }));
    }
    setLastGreetedMatch({
      myDollName: selectedMyDoll?.dollName || '薄荷橡果',
      targetName: target.dollName,
      targetMbti: target.mbti,
      greeting: target.greeting,
    });
  };

  const handleTogglePostBump = (postId: string) => {
    haptic('light');
    setSquareState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => {
        if (p.id !== postId) return p;
        const nextBumped = !p.bumpedByMe;
        return {
          ...p,
          bumpedByMe: nextBumped,
          bumps: Math.max(0, p.bumps + (nextBumped ? 1 : -1)),
        };
      }),
    }));
  };

  const handleAddComment = (e: FormEvent, postId: string) => {
    e.preventDefault();
    const text = commentDraft.trim();
    if (!text) return;
    haptic('selection');
    const author = composerAuthor.trim() || '手作同好';
    setSquareState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                {
                  id: `sq_c_${Date.now()}`,
                  author,
                  mbti: selectedMyDoll?.mbti,
                  content: text,
                  createdAt: '刚刚',
                },
              ],
            }
          : p
      ),
    }));
    setCommentDraft('');
  };

  const handleDeleteUserPost = (postId: string) => {
    haptic('light');
    setSquareState((prev) => ({
      ...prev,
      posts: prev.posts.filter((p) => p.id !== postId),
    }));
    if (openCommentPostId === postId) setOpenCommentPostId(null);
  };

  const openComposer = (presetTopic?: string) => {
    haptic('medium');
    if (presetTopic) {
      setComposerTopicTag(presetTopic);
      setComposerCategory('topic');
    } else {
      setComposerCategory('diary');
    }
    if (!composerOptions.some((o) => o.key === composerPickKey) && composerOptions[0]) {
      setComposerPickKey(composerOptions[0].key);
    }
    setComposerOpen(true);
  };

  const handlePublishPost = (e: FormEvent) => {
    e.preventDefault();
    const text = composerContent.trim();
    if (!text) return;

    const chosen =
      composerOptions.find((o) => o.key === composerPickKey) || composerOptions[0];
    if (!chosen) return;

    const safeAuthor = composerAuthor.trim() || '手作同好';
    try {
      window.localStorage.setItem(SQUARE_NICKNAME_KEY, safeAuthor);
    } catch {
      // ignore storage errors
    }

    const newPost: SquarePost = {
      id: `sq_user_${Date.now()}`,
      category: composerCategory,
      author: safeAuthor,
      dollName: chosen.dollName,
      mbti: chosen.mbti,
      personaName: chosen.personaName,
      imageUrl: chosen.imageUrl,
      topicTag: composerTopicTag,
      content: text,
      materialTags: chosen.materialTags,
      bumps: 1,
      bumpedByMe: true,
      comments: [],
      createdAt: '刚刚',
      demoDollId: chosen.demoDollId,
      isUserCreated: true,
    };

    haptic('success');
    setSquareState((prev) => ({
      ...prev,
      posts: [newPost, ...prev.posts],
    }));
    setCategoryTab('all');
    if (activeTopicTag !== 'ALL' && activeTopicTag !== composerTopicTag) {
      setActiveTopicTag('ALL');
    }
    setComposerContent('');
    setComposerOpen(false);
  };

  return (
    <div className="max-w-[1160px] mx-auto px-3.5 sm:px-8 py-4 sm:py-6 space-y-5 sm:space-y-6">
      {/* Header on Moss-Green Linen Canvas */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-dashed border-[#DFD7C8]/30 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-atelier-num italic tracking-[0.08em] text-[#D5E2D4]">
            <span>NutShell Bump Square · 线上相遇，线下相连</span>
          </div>
          <h1 className="font-editorial text-2xl sm:text-[28px] font-semibold tracking-tight text-[#F8F4EC]">
            碰碰广场
          </h1>
          <p className="text-xs sm:text-[13px] text-[#E0EAE0] max-w-2xl">
            晒出你的手作果壳娃娃，按 MBTI 碰一碰遇见同好，参与每周手帐话题打卡。
          </p>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
          <span className="px-2.5 py-1 rounded-[7px] bg-white/8 border border-[#DFD7C8]/25 text-[11.5px] font-mono tabular-nums text-[#E8F0E5] whitespace-nowrap">
            {posts.length} 条动态 · {totalBumps} 次碰一碰
          </span>
          <button
            type="button"
            onClick={() => openComposer()}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium btn-denim-sage whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>发布晒娃</span>
          </button>
        </div>
      </header>

      {/* Module A: MBTI 同好碰一碰 Match Bar */}
      <section aria-label="MBTI 同好碰一碰" className="studio-card rounded-[12px] p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 font-editorial text-base font-semibold text-[#342920]">
              <HeartHandshake className="w-4 h-4 text-[#3B5847]" />
              <span>MBTI 同好碰一碰</span>
            </span>
            <span className="text-[11px] text-[#7D6C5F]">
              代表娃娃：
            </span>
            <select
              aria-label="选择代表娃娃"
              value={selectedMyDoll?.key || ''}
              onChange={(e) => {
                haptic('selection');
                setSelectedMyDollKey(e.target.value);
                setMatchRotation(0);
                setLastGreetedMatch(null);
              }}
              className="px-2.5 py-1 text-xs font-medium rounded-lg border border-[#D8CCB7] bg-[#FAF6ED] text-[#342920] focus:outline-none focus:border-[#3B5847]"
            >
              {ownedCandidates.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.dollName} · {d.mbti} {d.isPersonal ? '(我的)' : '(常驻)'}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              haptic('selection');
              setMatchRotation((r) => r + 1);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#3B5847] hover:underline self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>换一批同好</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {displayedMatches.map((m) => {
            const groupKey = getMbtiGroup(m.mbti);
            const badgeClass = GROUP_BADGE_STYLE[groupKey] || GROUP_BADGE_STYLE.NF;
            const bumped = bumpedMatchIds.includes(m.id);

            return (
              <div
                key={m.id}
                className="flex items-center gap-3 rounded-[10px] border border-[#E4D9C6] bg-[#FAF6ED] p-2.5"
              >
                <div className="w-14 h-14 shrink-0 rounded-[7px] bg-white border border-[#E6DBC8] overflow-hidden p-1">
                  <SafeImage
                    src={m.imageUrl}
                    alt={`${m.mbti} ${m.dollName}`}
                    className="w-full h-full object-contain"
                    fallbackTitle={m.dollName}
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-editorial text-sm font-semibold text-[#342920] truncate">
                      {m.dollName}
                    </span>
                    <span
                      className={`px-1.5 py-[1px] rounded border text-[10px] font-mono font-semibold shrink-0 ${badgeClass}`}
                    >
                      {m.mbti}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#3B5847] truncate">
                      {m.score}% {m.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleBumpMatch(m)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors ${
                        bumped
                          ? 'bg-[#E3EDE5] text-[#2B4E3C] border border-[#B6CDBE]'
                          : 'bg-[#4B6B58] text-[#FAF6EE] hover:bg-[#3E5A49]'
                      }`}
                    >
                      {bumped ? (
                        <span className="inline-flex items-center gap-0.5">
                          <Check className="w-3 h-3" />
                          <span>已碰过</span>
                        </span>
                      ) : (
                        '碰一碰'
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <AnimatePresence>
          {lastGreetedMatch && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-lg border border-[#C6DBC9] bg-[#EDF5EE] px-3 py-2 text-xs text-[#2B4E3C] flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                「<strong>{lastGreetedMatch.myDollName}</strong>」轻轻碰了碰{' '}
                {lastGreetedMatch.targetMbti}「<strong>{lastGreetedMatch.targetName}</strong>」：
                “{lastGreetedMatch.greeting}”
              </span>
              <button
                type="button"
                onClick={() => setLastGreetedMatch(null)}
                aria-label="收起打招呼提示"
                className="text-[#567965] hover:text-[#2B4E3C]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Module B: Weekly Topic Pills on Moss-Green Linen */}
      <section aria-label="每周手帐话题" className="space-y-2.5">
        <div className="flex items-center sm:flex-wrap gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => {
              haptic('selection');
              setActiveTopicTag('ALL');
            }}
            className={`px-3 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition-colors ${
              activeTopicTag === 'ALL'
                ? 'bg-[#F6F0E3] text-[#2F251D] border border-[#F6F0E3] shadow-sm'
                : 'bg-white/8 border border-[#DFD7C8]/28 text-[#E8F0E5] hover:bg-white/14 hover:text-white'
            }`}
          >
            全部话题
          </button>
          {SQUARE_TOPICS.map((topic) => {
            const active = activeTopicTag === topic.tag;
            const count = topicCountMap.get(topic.tag) || 0;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  haptic('selection');
                  setActiveTopicTag(active ? 'ALL' : topic.tag);
                }}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-[7px] text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#F6F0E3] text-[#2F251D] border border-[#F6F0E3] shadow-sm'
                    : 'bg-white/8 border border-[#DFD7C8]/28 text-[#E8F0E5] hover:bg-white/14 hover:text-white'
                }`}
              >
                <Hash className="w-3 h-3 opacity-80" />
                <span>{topic.title}</span>
                <span className="opacity-70 text-[10.5px]">({count})</span>
              </button>
            );
          })}
        </div>

        {activeTopicMeta && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-[8px] bg-white/8 border border-[#DFD7C8]/25 text-xs text-[#E8F0E5]">
            <span>
              <strong className="text-[#F8F4EC]">{activeTopicMeta.tag}</strong> ·{' '}
              {activeTopicMeta.subtitle}
            </span>
            <button
              type="button"
              onClick={() => openComposer(activeTopicMeta.tag)}
              className="px-2.5 py-1 rounded-md bg-[#F6F0E3] text-[#2F251D] font-medium hover:bg-white transition-colors"
            >
              参与「{activeTopicMeta.title}」打卡
            </button>
          </div>
        )}
      </section>

      {/* Module C: Feed Category Segmented Tabs + Scrapbook Post Grid */}
      <section aria-label="晒娃动态流" className="space-y-4 sm:space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="动态分类"
            className="ios-segmented grid grid-cols-4 flex-1 sm:flex-none sm:w-[380px]"
          >
            {FEED_TABS.map((tab) => {
              const active = categoryTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    haptic('selection');
                    setCategoryTab(tab.key);
                  }}
                  className={`relative py-2 px-2 text-[12px] font-medium rounded-[10px] transition-colors whitespace-nowrap ${
                    active ? 'text-[#382A22]' : 'text-[#7D6C5F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="square-feed-tab-thumb"
                      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                      className="absolute inset-0 ios-segmented-thumb"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <span className="text-xs font-mono text-[#E0EAE0]">
            当前展示 {filteredPosts.length} 条
          </span>
        </div>

        {filteredPosts.length === 0 ? (
          <div className="studio-card rounded-[12px] p-8 text-center space-y-3">
            <p className="font-editorial text-lg font-semibold text-[#382A22]">
              这个分类下还没有动态
            </p>
            <p className="text-xs text-[#6B5A4C]">
              来发第一条晒娃动态，或者切换全部查看大家的手作日常。
            </p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => openComposer(activeTopicMeta?.tag)}
                className="btn-capsule-primary px-4 py-2 text-xs font-medium"
              >
                发布动态
              </button>
              <button
                type="button"
                onClick={() => {
                  setCategoryTab('all');
                  setActiveTopicTag('ALL');
                }}
                className="btn-paper-soft px-4 py-2 text-xs font-medium"
              >
                查看全部动态
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
            {filteredPosts.map((post, index) => {
              const groupKey = getMbtiGroup(post.mbti);
              const badgeClass = GROUP_BADGE_STYLE[groupKey] || GROUP_BADGE_STYLE.NF;
              const isCommentsOpen = openCommentPostId === post.id;

              return (
                <article
                  key={post.id}
                  style={{ '--card-tilt': getCardTilt(index) } as CSSProperties}
                  className="group scrapbook-card-messy p-4 flex flex-col"
                >
                  <ScrapbookPaperStack variant={index} group={groupKey} />

                  <div className="relative z-10 flex flex-col justify-between gap-3 flex-1">
                    {/* Card Header: Author + Date | MBTI Badge + Wood Button */}
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <div className="min-w-0 flex items-center gap-1.5 text-[11px] text-[#7D6C5F]">
                        <span className="font-medium text-[#463B32] truncate">
                          {post.author}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{post.createdAt}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-[4px] border text-[11px] font-mono font-semibold ${badgeClass}`}
                        >
                          {post.mbti}
                        </span>
                        {post.isUserCreated ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteUserPost(post.id)}
                            aria-label="删除这条动态"
                            className="p-0.5 text-[#9A887B] hover:text-[#9E3D2E] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <WoodButtonIcon />
                        )}
                      </div>
                    </div>

                    {/* Photo Print */}
                    <div className="scrapbook-photo-print">
                      <ScrapbookPhotoDecor variant={index} />
                      <div className="relative aspect-square w-full overflow-hidden bg-white">
                        <SafeImage
                          src={post.imageUrl}
                          alt={`${post.dollName} · ${post.mbti}`}
                          loading="lazy"
                          className="w-full h-full object-contain p-1.5 transition-transform duration-500 ease-out group-hover:scale-[1.02]"
                          fallbackTitle={post.dollName}
                        />
                      </div>
                    </div>

                    {/* Body: Doll Name + Topic + Caption + Material Chips */}
                    <div className="px-0.5 space-y-2 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-editorial text-[18px] font-semibold text-[#382A22] truncate">
                          {post.dollName}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            haptic('selection');
                            setActiveTopicTag(
                              activeTopicTag === post.topicTag ? 'ALL' : post.topicTag
                            );
                          }}
                          className="scrapbook-stamp shrink-0 hover:brightness-95 transition-all"
                        >
                          {post.topicTag}
                        </button>
                      </div>

                      <p className="text-[12px] text-[#5B4B3E] leading-relaxed">
                        {post.content}
                      </p>

                      {post.materialTags.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {post.materialTags.slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 rounded bg-[#EFE7D7] text-[#6B5A4C] border border-[#E0D4BE] text-[10px]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Interactive Footer */}
                    <div className="pt-2.5 border-t border-dashed border-[#D8CCB7] space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleTogglePostBump(post.id)}
                            aria-pressed={Boolean(post.bumpedByMe)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                              post.bumpedByMe
                                ? 'bg-[#4B6B58] text-[#FAF6EE]'
                                : 'bg-[#F0E8D8] text-[#463B32] hover:bg-[#E6DCC8]'
                            }`}
                          >
                            <HeartHandshake className="w-3.5 h-3.5" />
                            <span>碰一下 ({post.bumps})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              haptic('selection');
                              setOpenCommentPostId(isCommentsOpen ? null : post.id);
                              setCommentDraft('');
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                              isCommentsOpen
                                ? 'bg-[#E5EFE9] text-[#2F5B4F] border border-[#B6CDBE]'
                                : 'bg-[#F0E8D8] text-[#463B32] hover:bg-[#E6DCC8]'
                            }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>留言 ({post.comments.length})</span>
                          </button>
                        </div>

                        {post.demoDollId ? (
                          <Link
                            to={`/d/${post.demoDollId}/chat`}
                            onClick={() => haptic('selection')}
                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#3B5847] hover:underline whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>试聊</span>
                          </Link>
                        ) : (
                          <Link
                            to={`/create?personaId=${encodeURIComponent(
                              `persona_${post.mbti.toLowerCase()}`
                            )}`}
                            onClick={() => haptic('selection')}
                            className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#3B5847] hover:underline whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>定制同款</span>
                          </Link>
                        )}
                      </div>

                      {/* Expandable Comments Box */}
                      {isCommentsOpen && (
                        <div className="rounded-lg bg-[#FAF6ED] border border-[#E2D6C3] p-2.5 space-y-2">
                          {post.comments.length === 0 ? (
                            <p className="text-[11px] text-[#8E7C6E]">
                              还没有留言，留下第一句吧～
                            </p>
                          ) : (
                            <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                              {post.comments.map((c) => (
                                <li
                                  key={c.id}
                                  className="text-[11.5px] text-[#463B32] leading-snug"
                                >
                                  <span className="font-semibold text-[#342920]">
                                    {c.author}
                                  </span>
                                  {c.mbti && (
                                    <span className="ml-1 font-mono text-[10px] text-[#4B6B58]">
                                      ({c.mbti})
                                    </span>
                                  )}
                                  <span className="mx-1 text-[#8E7C6E]">:</span>
                                  <span>{c.content}</span>
                                </li>
                              ))}
                            </ul>
                          )}

                          <form
                            onSubmit={(e) => handleAddComment(e, post.id)}
                            className="flex items-center gap-1.5 pt-1 border-t border-dashed border-[#DFD4C0]"
                          >
                            <input
                              type="text"
                              value={commentDraft}
                              onChange={(e) => setCommentDraft(e.target.value)}
                              maxLength={120}
                              placeholder="写句暖心留言…"
                              aria-label="评论内容"
                              className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-white border border-[#DFD4C0] rounded-md text-[#342920] placeholder:text-[#9A887B] focus:outline-none focus:border-[#3B5847]"
                            />
                            <button
                              type="submit"
                              disabled={!commentDraft.trim()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#4B6B58] text-[#FAF6EE] text-[11px] font-medium disabled:opacity-45"
                            >
                              <Send className="w-3 h-3" />
                              <span>发送</span>
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Composer Modal */}
      {composerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="square-composer-title"
          onClick={() => setComposerOpen(false)}
          className="fixed inset-0 z-50 bg-[#18291E]/76 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <form
            onSubmit={handlePublishPost}
            onClick={(e) => e.stopPropagation()}
            className="studio-card relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-[12px] p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#D8CCB7] pb-3">
              <h2
                id="square-composer-title"
                className="font-editorial text-lg font-semibold text-[#342920]"
              >
                发布我的晒娃动态
              </h2>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                aria-label="关闭发布窗口"
                className="p-1.5 rounded-[7px] border border-[#D8CCB7] bg-white/70 text-[#463B32] hover:bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Doll Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#342920]">
                  选择出镜果壳娃娃
                </label>
                <button
                  type="button"
                  onClick={() => setShowAll16InComposer((v) => !v)}
                  className="text-[11px] font-medium text-[#3B5847] hover:underline"
                >
                  {showAll16InComposer ? '切回我的与常驻款' : '从全部 16 型挑选'}
                </button>
              </div>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {composerOptions.map((opt) => {
                  const picked = composerPickKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        haptic('selection');
                        setComposerPickKey(opt.key);
                      }}
                      className={`shrink-0 w-20 rounded-lg border p-1.5 text-center transition-colors ${
                        picked
                          ? 'border-[#3B5847] bg-[#E8F1EB]'
                          : 'border-[#E2D8C7] bg-white hover:border-[#C5B8A3]'
                      }`}
                    >
                      <div className="w-full aspect-square rounded bg-white overflow-hidden">
                        <SafeImage
                          src={opt.imageUrl}
                          alt={opt.dollName}
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="mt-1 text-[10.5px] font-medium text-[#342920] truncate">
                        {opt.dollName}
                      </div>
                      <div className="font-mono text-[9.5px] text-[#7D6C5F]">{opt.mbti}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Nickname + Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="squareAuthor" className="text-xs font-medium text-[#342920]">
                  你的署名
                </label>
                <input
                  id="squareAuthor"
                  type="text"
                  maxLength={20}
                  value={composerAuthor}
                  onChange={(e) => setComposerAuthor(e.target.value)}
                  placeholder="例如：小林"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-[#DFD4C0] rounded-lg text-[#342920] focus:outline-none focus:border-[#3B5847]"
                />
              </div>

              <div className="space-y-1">
                <span className="block text-xs font-medium text-[#342920]">动态分类</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { key: 'diary', label: '晒娃日记' },
                      { key: 'match', label: '碰友匹配' },
                      { key: 'topic', label: '话题打卡' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setComposerCategory(cat.key)}
                      className={`py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                        composerCategory === cat.key
                          ? 'border-[#3B5847] bg-[#E8F1EB] text-[#224234]'
                          : 'border-[#E2D8C7] bg-white text-[#6B5A4C]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Topic Tags */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#342920]">参与话题</span>
              <div className="flex flex-wrap gap-1.5">
                {SQUARE_TOPICS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setComposerTopicTag(t.tag)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                      composerTopicTag === t.tag
                        ? 'border-[#3B5847] bg-[#E8F1EB] text-[#224234]'
                        : 'border-[#E2D8C7] bg-white text-[#6B5A4C]'
                    }`}
                  >
                    {t.tag}
                  </button>
                ))}
              </div>
            </div>

            {/* Caption */}
            <div className="space-y-1.5">
              <label htmlFor="squareCaption" className="text-xs font-medium text-[#342920]">
                想说的话
              </label>
              <textarea
                id="squareCaption"
                rows={3}
                required
                maxLength={240}
                value={composerContent}
                onChange={(e) => setComposerContent(e.target.value)}
                placeholder="聊聊这只果壳娃娃的配色、今天的手作灵感，或召唤同频搭子来碰一碰…"
                className="w-full px-3 py-2 text-xs bg-white border border-[#DFD4C0] rounded-lg text-[#342920] focus:outline-none focus:border-[#3B5847]"
              />
              <div className="flex flex-wrap gap-1.5">
                {QUICK_INSPIRATIONS.map((snippet) => (
                  <button
                    key={snippet}
                    type="button"
                    onClick={() => setComposerContent(snippet)}
                    className="px-2 py-0.5 rounded bg-[#EFE7D7] text-[10.5px] text-[#5B4B3E] hover:bg-[#E5DAC4] text-left"
                  >
                    + {snippet}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-dashed border-[#D8CCB7]">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="btn-paper-soft px-4 py-2 text-xs font-medium"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!composerContent.trim()}
                className="btn-capsule-primary px-5 py-2 text-xs font-medium disabled:opacity-50"
              >
                发到碰碰广场
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
