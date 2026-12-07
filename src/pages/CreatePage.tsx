import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  MessageCircle,
  Palette,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { api, ApiError, compressImageForUpload, generateIdempotencyKey } from '../lib/api';
import type {
  AccessoryOption,
  FallbackTemplate,
  MaterialCategory,
  MbtiRecommendation,
  MbtiQuizAnswers,
  PersonaPublic,
  PickupOrder,
} from '../lib/types';
import { WatercolorPersonaGridSkeleton } from '../components/WatercolorLoader';
import { MbtiScenarioPanel, useScenarioQuiz } from '../components/MbtiScenarioPanel';
import { PortraitCapture } from '../components/PortraitCapture';
import { MaterialPlanList } from '../components/MaterialPlanList';
import { PickupOrderCard } from '../components/PickupOrderCard';
import { PersonaChatDialog } from '../components/PersonaChatDialog';
import { haptic } from '../lib/haptics';
import {
  clearDraftPickupRecord,
  emitPickupOrderSync,
  getOrCreateCardPickupKey,
  getSavedDraftPickupOrderId,
  saveCardPickupOrderId,
} from '../lib/pickupStorage';
import {
  clearPendingNfcAlias,
  getPendingNfcAlias,
  normalizePendingNfcAlias,
  setPendingNfcAlias,
} from '../lib/pendingNfc';
import { composePhotoMaterials, recommendedMaterialIds, MATERIAL_CATEGORY_LABELS } from '../lib/materialCategories';
import { getPersonaHairColor } from '../lib/personaHairColors';
import {
  buildCustomDollDesign,
  CRAFT_PALETTE_PRESETS,
  FABRIC_SWATCH_OPTIONS,
  MAX_CUSTOM_MATERIALS,
  type CraftPalettePreset,
  type FabricSwatchOption,
} from '../lib/materialPalettes';

type WizardStep = 1 | 2 | 3;

const CATEGORY_ORDER: MaterialCategory[] = [
  'nut_body',
  'fruit_body',
  'fabric_outfit',
  'yarn_hair',
  'marine_charm',
  'hardware_charm',
  'dried_botanical',
];

const QUIZ_QUESTIONS = [
  { key: 'energy', text: '忙完一周，你更想怎样充电？', options: [['E', '和朋友聚一聚'], ['I', '自己安静待会儿']] },
  { key: 'perception', text: '拿到一袋做手工的材料，你先做什么？', options: [['S', '看看每件材料的质感和尺寸'], ['N', '想象它们能变成什么']] },
  { key: 'judgment', text: '两种设计意见不同，你通常先看什么？', options: [['T', '哪个更符合要求'], ['F', '哪个更照顾大家的感受']] },
  { key: 'lifestyle', text: '周末做手工时，你喜欢怎样安排？', options: [['J', '先列好步骤和时间'], ['P', '边做边尝试新想法']] },
] as const;

export function CreatePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const presetPersonaId = searchParams.get('personaId') || '';
  const queryNfcAlias = normalizePendingNfcAlias(searchParams.get('nfcAlias'));
  const [pendingNfcAlias, setPendingNfcAliasState] = useState<string | null>(() =>
    queryNfcAlias ? setPendingNfcAlias(queryNfcAlias) : getPendingNfcAlias()
  );

  useEffect(() => {
    if (queryNfcAlias) {
      setPendingNfcAliasState(setPendingNfcAlias(queryNfcAlias));
    }
  }, [queryNfcAlias]);

  const handleClearPendingNfc = () => {
    haptic('selection');
    clearPendingNfcAlias();
    setPendingNfcAliasState(null);
    if (searchParams.has('nfcAlias')) {
      const next = new URLSearchParams(searchParams);
      next.delete('nfcAlias');
      setSearchParams(next, { replace: true });
    }
  };

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const [personas, setPersonas] = useState<PersonaPublic[]>([]);
  const [accessories, setAccessories] = useState<AccessoryOption[]>([]);
  const [templates, setTemplates] = useState<FallbackTemplate[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creationEnabled, setCreationEnabled] = useState(false);
  const [photoMbtiEnabled, setPhotoMbtiEnabled] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<MbtiQuizAnswers>({});
  const [personaToolsOpened, setPersonaToolsOpened] = useState(false);
  const [companionOpen, setCompanionOpen] = useState(false);

  const quizArea = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<WizardStep>(1);
  const [desktopRightTab, setDesktopRightTab] = useState<'persona' | 'accessories'>('persona');

  const [userNickname, setUserNickname] = useState('');
  const [personaId, setPersonaId] = useState('persona_enfp');
  const [personaMode, setPersonaMode] = useState<'scenario' | 'manual' | 'quiz'>(
    presetPersonaId ? 'manual' : 'scenario'
  );
  const [scenarioOpened, setScenarioOpened] = useState(false);
  const scenarioQuiz = useScenarioQuiz(scenarioOpened);
  const confirmedRole = useRef<string | null>(null);
  const roleRevision = useRef(0);
  const manualMaterials = useRef(false);
  const photoRevision = useRef(0);
  const photoAbortRef = useRef<AbortController | null>(null);
  const quizInFlight = useRef(false);
  const lastPhotoResult = useRef<MbtiRecommendation | null>(null);
  const [showAllPersonas, setShowAllPersonas] = useState(true);
  const [selectedAccessories, setSelectedAccessories] = useState<string[]>([]);
  const [selectedFabricChoice, setSelectedFabricChoice] = useState<{
    id: string;
    variant: string;
  } | null>(null);
  const [materialCategoryTab, setMaterialCategoryTab] = useState<'ALL' | MaterialCategory>('ALL');
  const [materialSearch, setMaterialSearch] = useState('');

  const [photoAnalyzing, setPhotoAnalyzing] = useState(false);
  const [quizScoring, setQuizScoring] = useState(false);
  const pendingAnalysis = photoAnalyzing ? 'photo' : quizScoring ? 'quiz' : null;
  const recommending = pendingAnalysis !== null;
  const [recommendation, setRecommendation] = useState<MbtiRecommendation | null>(null);
  const [recommendError, setRecommendError] = useState<string | null>(null);
  const [photoRecommendation, setPhotoRecommendation] = useState<MbtiRecommendation | null>(null);
  const [photoRecommendError, setPhotoRecommendError] = useState<string | null>(null);
  const draftRef = useRef<HTMLElement>(null);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoPreparing, setPhotoPreparing] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const idemKeyRef = useRef<string>(generateIdempotencyKey('card'));
  const activePickupOrderRef = useRef<PickupOrder | null>(null);
  const usesSuggestedDesign = photoRecommendation?.primaryPersonaId === personaId &&
    photoRecommendation.suggestedMaterialIds.length === selectedAccessories.length &&
    photoRecommendation.suggestedMaterialIds.every(id => selectedAccessories.includes(id)) &&
    (photoRecommendation.photoFabricId ?? null) === (selectedFabricChoice?.id ?? null) &&
    (photoRecommendation.photoFabricVariant ?? null) === (selectedFabricChoice?.variant ?? null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const capabilities = await api.capabilities();
        if (!active) return;
        setCreationEnabled(capabilities.imageGenerationEnabled);
        setPhotoMbtiEnabled(capabilities.photoMbtiEnabled);
        const startWithGuide = !capabilities.photoMbtiEnabled && !presetPersonaId;
        setPersonaMode(startWithGuide ? 'scenario' : 'manual');
        setScenarioOpened(startWithGuide);
        await api.initSession();
        const [pList, aList, references] = await Promise.all([
          api.listPersonas(),
          api.listAccessories(),
          capabilities.photoMbtiEnabled ? api.listTemplates().catch(() => []) : Promise.resolve([]),
        ]);
        if (!active) return;
        setPersonas(pList);
        setAccessories(aList);
        setTemplates(references);

        const matchedPreset = presetPersonaId
          ? pList.find((p) => p.id === presetPersonaId || p.mbti.toLowerCase() === presetPersonaId.toLowerCase())
          : undefined;
        const initialPersona = matchedPreset ?? pList[0];
        if (initialPersona) {
          setPersonaId(initialPersona.id);
          if (!initialPersona.featured) {
            setShowAllPersonas(true);
          }
          confirmedRole.current = matchedPreset?.id ?? null;
          setSelectedAccessories(recommendedMaterialIds(initialPersona.recommendedMaterials, aList));
        }
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : '定制页面暂时不可用');
      } finally {
        if (active) setLoadingInit(false);
      }
    })();
    return () => { active = false; };
  }, [presetPersonaId]);

  useEffect(() => {
    const url = photoFile ? URL.createObjectURL(photoFile) : null;
    setPhotoPreviewUrl(url);
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [photoFile]);

  useEffect(() => {
    if (photoRecommendation) draftRef.current?.scrollIntoView({ block: 'nearest' });
  }, [photoRecommendation]);

  const clearPhoto = () => {
    photoRevision.current += 1;
    photoAbortRef.current?.abort();
    photoAbortRef.current = null;
    lastPhotoResult.current = null;
    setCompanionOpen(false);
    setPhotoFile(null);
    setPhotoError(null);
    setPhotoRecommendError(null);
    setPhotoRecommendation(null);
    setSelectedFabricChoice(null);
    idemKeyRef.current = generateIdempotencyKey('card');
  };

  const forSelectedRole = (photo: MbtiRecommendation, role: PersonaPublic): MbtiRecommendation => ({
    ...photo, primaryPersonaId: role.id, primaryMbti: role.mbti,
    alternateMbtis: [...new Set([photo.primaryMbti, ...photo.alternateMbtis])].filter(mbti => mbti !== role.mbti).slice(0, 2),
    reason: `沿用你选定的「${role.name}」，${photo.photoAccentIds?.length || photo.photoFaceId ? '按照片配色与画面特征搭配了专属布料和饰件。' : '按照片的配色搭配在库布料。'}`,
    ...composePhotoMaterials(
      role.recommendedMaterials ?? [],
      photo.photoFabricId,
      accessories,
      photo.photoFabricVariant,
      photo.photoAccentIds ?? [],
      photo.photoFaceId,
    ),
  });

  const applyPersonaSelection = (target: string, suggestedIds?: string[]) => {
    const role = personas.find(item => item.id === target || item.mbti === target.toUpperCase());
    if (!role) return;
    setCompanionOpen(false);
    confirmedRole.current = role.id;
    roleRevision.current += 1;
    manualMaterials.current = false;
    setPersonaId(role.id);
    if (!role.featured) setShowAllPersonas(true);
    if (lastPhotoResult.current) {
      const combined = forSelectedRole(lastPhotoResult.current, role);
      setPhotoRecommendation(combined);
      setSelectedAccessories(combined.suggestedMaterialIds);
      setSelectedFabricChoice(
        combined.photoFabricId && combined.photoFabricVariant
          ? { id: combined.photoFabricId, variant: combined.photoFabricVariant }
          : null
      );
    } else {
      setSelectedAccessories(recommendedMaterialIds(suggestedIds ?? role.recommendedMaterials, accessories));
      setSelectedFabricChoice(null);
    }
    idemKeyRef.current = generateIdempotencyKey('card');
    haptic('selection');
  };

  const analyzePhoto = async (file: File, revision = photoRevision.current) => {
    if (!photoMbtiEnabled) return;
    photoAbortRef.current?.abort();
    const controller = new AbortController();
    photoAbortRef.current = controller;
    setPhotoAnalyzing(true);
    setPhotoRecommendError(null);
    try {
      const result = await api.recommendMbti({
        photo: file,
        personaId: confirmedRole.current ?? undefined,
        signal: controller.signal,
      });
      if (revision !== photoRevision.current || controller.signal.aborted) return;
      lastPhotoResult.current = result;
      const role = personas.find(item => item.id === confirmedRole.current);
      const combined = role && role.id !== result.primaryPersonaId ? forSelectedRole(result, role) : result;
      setPhotoRecommendation(combined);
      if (!role) setPersonaId(combined.primaryPersonaId);
      if (!personas.find(item => item.id === combined.primaryPersonaId)?.featured) setShowAllPersonas(true);
      if (!manualMaterials.current) {
        setSelectedAccessories(combined.suggestedMaterialIds);
        setSelectedFabricChoice(
          combined.photoFabricId && combined.photoFabricVariant
            ? { id: combined.photoFabricId, variant: combined.photoFabricVariant }
            : null
        );
      }
      idemKeyRef.current = generateIdempotencyKey('card');
      haptic('success');
    } catch (err) {
      if (controller.signal.aborted || revision !== photoRevision.current) return;
      setPhotoRecommendError(err instanceof ApiError && err.status === 504
        ? '照片分析超时，已保留原照片。点「重试分析」即可继续。'
        : err instanceof ApiError ? err.message : '连接中断，照片已保留。联网后可重试分析。');
    } finally {
      if (photoAbortRef.current === controller) {
        photoAbortRef.current = null;
        setPhotoAnalyzing(false);
      }
    }
  };

  const acceptImageBlob = async (blob: Blob) => {
    if (blob.size > 24 * 1024 * 1024) {
      setPhotoError('这张照片太大，请从相册选一张小于 24 MB 的照片。');
      return;
    }
    const revision = ++photoRevision.current;
    setPhotoPreparing(true);
    setPhotoError(null);
    let file: File;
    try {
      file = await compressImageForUpload(blob);
      if (revision !== photoRevision.current) return;
      if (file.size > 2 * 1024 * 1024) {
        setPhotoError('压缩后图片仍大于 2 MB，请换一张照片。');
        return;
      }
      setPhotoFile(file);
      lastPhotoResult.current = null;
      setCompanionOpen(false);
      setPhotoRecommendation(null);
      setPhotoRecommendError(null);
      idemKeyRef.current = generateIdempotencyKey('card');
      haptic('success');
    } catch {
      if (revision === photoRevision.current) setPhotoError('浏览器无法读取这张照片，请尝试 JPEG、PNG 或 WebP。');
      return;
    } finally {
      if (revision === photoRevision.current) setPhotoPreparing(false);
    }
    if (photoMbtiEnabled) await analyzePhoto(file, revision);
  };

  const scoreQuickQuiz = async () => {
    if (quizInFlight.current) return;
    const revision = roleRevision.current;
    quizInFlight.current = true;
    setQuizScoring(true);
    setRecommendError(null);
    try {
      const result = await api.recommendMbti({ quizAnswers });
      setRecommendation(result);
      if (roleRevision.current === revision) applyPersonaSelection(result.primaryPersonaId, result.suggestedMaterialIds);
    } catch (err) {
      setRecommendError(err instanceof Error ? err.message : '连接中断，联网后可重试快测。');
    } finally {
      quizInFlight.current = false;
      setQuizScoring(false);
    }
  };

  const toggleAccessory = (id: string) => {
    manualMaterials.current = true;
    haptic('selection');
    setSelectedAccessories((prev) => {
      if (prev.includes(id)) {
        if (selectedFabricChoice?.id === id) setSelectedFabricChoice(null);
        return prev.filter((x) => x !== id);
      }
      return prev.length < MAX_CUSTOM_MATERIALS ? [...prev, id] : prev;
    });
    idemKeyRef.current = generateIdempotencyKey('card');
  };

  const applyRecommendedMaterials = () => {
    if (!activePersona) return;
    manualMaterials.current = false;
    if (photoRecommendation) {
      setSelectedAccessories(photoRecommendation.suggestedMaterialIds);
      setSelectedFabricChoice(
        photoRecommendation.photoFabricId && photoRecommendation.photoFabricVariant
          ? { id: photoRecommendation.photoFabricId, variant: photoRecommendation.photoFabricVariant }
          : null
      );
    } else {
      setSelectedAccessories(recommendedMaterialIds(activePersona.recommendedMaterials, accessories));
      setSelectedFabricChoice(null);
    }
    idemKeyRef.current = generateIdempotencyKey('card');
    haptic('success');
  };

  const selectFabricSwatch = (option: FabricSwatchOption) => {
    manualMaterials.current = true;
    setSelectedFabricChoice({ id: option.materialId, variant: option.variant });
    setSelectedAccessories((prev) => {
      const fabricIds = new Set(
        accessories.filter((a) => a.category === 'fabric_outfit').map((a) => a.id)
      );
      const firstFabricIdx = prev.findIndex((id) => fabricIds.has(id));
      let next: string[];
      if (firstFabricIdx >= 0) {
        next = prev.map((id, idx) => (idx === firstFabricIdx ? option.materialId : id));
      } else if (prev.length < MAX_CUSTOM_MATERIALS) {
        const insertAt = prev.length > 0 ? 1 : 0;
        next = [...prev.slice(0, insertAt), option.materialId, ...prev.slice(insertAt)];
      } else {
        next = prev;
      }
      return Array.from(new Set(next)).slice(0, MAX_CUSTOM_MATERIALS);
    });
    idemKeyRef.current = generateIdempotencyKey('card');
    haptic('selection');
  };

  const applyPalettePreset = (preset: CraftPalettePreset) => {
    const validIds = preset.materialIds
      .filter((id) => accessories.some((item) => item.id === id))
      .slice(0, MAX_CUSTOM_MATERIALS);
    if (validIds.length === 0) return;
    const swatch = FABRIC_SWATCH_OPTIONS.find((s) => s.key === preset.swatchKey);
    manualMaterials.current = true;
    setSelectedAccessories(validIds);
    setSelectedFabricChoice(
      swatch && validIds.includes(swatch.materialId)
        ? { id: swatch.materialId, variant: swatch.variant }
        : null
    );
    idemKeyRef.current = generateIdempotencyKey('card');
    haptic('selection');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || photoPreparing || recommending || !creationEnabled) return;
    setSubmitError(null);

    if (!photoFile) {
      setSubmitError('请先在第 1 步上传或拍摄参考照片。');
      setStep(1);
      return;
    }
    if (!userNickname.trim()) {
      setSubmitError('请先在第 1 步填写果壳娃娃称呼。');
      setStep(1);
      return;
    }

    haptic('medium');
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('photo', photoFile);
      formData.append('userNickname', userNickname.trim());
      formData.append('personaId', personaId);
      formData.append('accessoryIds', JSON.stringify(selectedAccessories));
      if (photoRecommendation?.photoStyle) {
        formData.set('photoStyle', photoRecommendation.photoStyle);
      }
      if (selectedMaterials.length > 0) {
        formData.set(
          'dollDesign',
          usesSuggestedDesign && photoRecommendation?.dollDesign
            ? photoRecommendation.dollDesign
            : buildCustomDollDesign(selectedMaterials, selectedFabricChoice)
        );
      }

      const res = await api.createCard(formData, idemKeyRef.current);
      const pickupOrderId = activePickupOrderRef.current?.id ?? getSavedDraftPickupOrderId();
      if (pickupOrderId) {
        saveCardPickupOrderId(res.cardId, pickupOrderId);
        clearDraftPickupRecord();
        activePickupOrderRef.current = null;
        void api
          .linkPickupOrderCard(pickupOrderId, res.cardId)
          .then(({ order }) => {
            saveCardPickupOrderId(res.cardId, order.id);
            emitPickupOrderSync(`card:${res.cardId}`, order);
          })
          .catch(() => {});
      } else if (selectedMaterials.length > 0) {
        const pickupKey = getOrCreateCardPickupKey(res.cardId);
        void api
          .createPickupOrder({
            idempotencyKey: pickupKey,
            cardId: res.cardId,
            customerName: userNickname.trim() || undefined,
            personaId: activePersona?.id,
            personaMbti: activePersona?.mbti,
            personaName: activePersona?.name,
            materialIds: selectedMaterials.map((m) => m.id),
            fabricChoice: selectedFabricChoice,
          })
          .then(({ order }) => {
            saveCardPickupOrderId(res.cardId, order.id);
            emitPickupOrderSync(`card:${res.cardId}`, order);
          })
          .catch(() => {});
      }
      navigate(`/create/processing?cardId=${encodeURIComponent(res.cardId)}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(`[${err.code}] ${err.message}`);
      } else {
        setSubmitError(err instanceof Error ? err.message : '提交定制失败');
      }
      setSubmitting(false);
    }
  };

  const featuredPersonas = personas.filter((p) => p.featured);
  const visiblePersonas = showAllPersonas ? personas : featuredPersonas;
  const activePersona = personas.find((p) => p.id === personaId);
  const step1Done = Boolean(photoFile && userNickname.trim());
  const selectedMaterials = selectedAccessories.flatMap(id => {
    const material = photoRecommendation?.materialPlan?.find(item => item.id === id) ??
      accessories.find(item => item.id === id);
    return material ? [material] : [];
  });

  const groupedMaterials = useMemo(() => {
    const groups = new Map<MaterialCategory, AccessoryOption[]>();
    for (const cat of CATEGORY_ORDER) {
      groups.set(cat, []);
    }
    for (const item of accessories) {
      const cat = (item.category || 'hardware_charm') as MaterialCategory;
      const list = groups.get(cat) ?? [];
      list.push(item);
      groups.set(cat, list);
    }
    return CATEGORY_ORDER.map((cat) => ({
      category: cat,
      label: MATERIAL_CATEGORY_LABELS[cat],
      items: groups.get(cat) ?? [],
    })).filter((g) => g.items.length > 0);
  }, [accessories]);

  const renderPaletteAndSwatchPicker = () => {
    const availableSwatches = FABRIC_SWATCH_OPTIONS.filter((opt) =>
      accessories.some((a) => a.id === opt.materialId)
    );
    const availablePresets = CRAFT_PALETTE_PRESETS.filter((preset) =>
      preset.materialIds.some((id) => accessories.some((a) => a.id === id))
    );

    return (
      <div className="space-y-3.5">
        {/* Curated Multi-Material Palette Themes */}
        {availablePresets.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#382A22]">
                <Palette className="w-3.5 h-3.5 text-[#3B5847]" />
                <span>主题配色一键套用</span>
              </span>
              {(photoRecommendation || activePersona) && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={applyRecommendedMaterials}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3B5847] hover:underline whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>恢复推荐搭配</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {availablePresets.map((preset) => {
                const presetValidIds = preset.materialIds.filter((id) =>
                  accessories.some((a) => a.id === id)
                );
                const matchedSwatch = FABRIC_SWATCH_OPTIONS.find((s) => s.key === preset.swatchKey);
                const active =
                  presetValidIds.length === selectedAccessories.length &&
                  presetValidIds.every((id) => selectedAccessories.includes(id)) &&
                  (!matchedSwatch || selectedFabricChoice?.variant === matchedSwatch.variant);

                return (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={submitting}
                    onClick={() => applyPalettePreset(preset)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11.5px] font-medium transition-colors ${
                      active
                        ? 'border-[#3B5847] bg-[#E8F1EB] text-[#224234]'
                        : 'border-[#E2D8C7] bg-white text-[#4A3C31] hover:border-[#C5B8A3]'
                    }`}
                  >
                    <span className="inline-flex items-center -space-x-1" aria-hidden="true">
                      <span
                        className="w-3 h-3 rounded-full border border-white shadow-2xs"
                        style={{ background: preset.colors[0] }}
                      />
                      <span
                        className="w-3 h-3 rounded-full border border-white shadow-2xs"
                        style={{ background: preset.colors[1] }}
                      />
                    </span>
                    <span>{preset.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 10 Fabric Color Swatches */}
        {availableSwatches.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#382A22]">服饰布料色样（自由换色）</span>
              {selectedFabricChoice && (
                <span className="text-[11px] font-medium text-[#3B5847]">
                  当前：{selectedFabricChoice.variant}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {availableSwatches.map((option) => {
                const active =
                  selectedFabricChoice?.id === option.materialId &&
                  selectedFabricChoice?.variant === option.variant &&
                  selectedAccessories.includes(option.materialId);

                return (
                  <button
                    key={option.key}
                    type="button"
                    disabled={submitting}
                    onClick={() => selectFabricSwatch(option)}
                    title={option.note}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors ${
                      active
                        ? 'border-[#3B5847] bg-[#E8F1EB] text-[#224234]'
                        : 'border-[#E2D8C7] bg-white text-[#4A3C31] hover:border-[#C5B8A3]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full border border-[#C6B9A4] shrink-0"
                      style={{ background: option.preview }}
                    />
                    <span>{option.label}</span>
                    {active && <Check className="w-3 h-3 text-[#3B5847]" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderMaterialPicker = () => {
    const q = materialSearch.trim().toLowerCase();
    const visibleGroups = groupedMaterials
      .filter((g) => materialCategoryTab === 'ALL' || g.category === materialCategoryTab)
      .map((g) => ({
        ...g,
        items: q
          ? g.items.filter(
              (m) =>
                m.label.toLowerCase().includes(q) ||
                m.material.toLowerCase().includes(q) ||
                (m.visualHint || '').toLowerCase().includes(q)
            )
          : g.items,
      }))
      .filter((g) => g.items.length > 0);

    return (
      <div className="space-y-3">
        {/* Category Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => {
              haptic('selection');
              setMaterialCategoryTab('ALL');
            }}
            className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors ${
              materialCategoryTab === 'ALL'
                ? 'bg-[#3B5847] text-[#FAF6EE] border-[#3B5847]'
                : 'bg-white text-[#6E5C50] border-[#E2D8C7] hover:border-[#C5B8A3]'
            }`}
          >
            全部 ({accessories.length})
          </button>
          {groupedMaterials.map((group) => {
            const active = materialCategoryTab === group.category;
            return (
              <button
                key={group.category}
                type="button"
                onClick={() => {
                  haptic('selection');
                  setMaterialCategoryTab(group.category);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap border transition-colors ${
                  active
                    ? 'bg-[#3B5847] text-[#FAF6EE] border-[#3B5847]'
                    : 'bg-white text-[#6E5C50] border-[#E2D8C7] hover:border-[#C5B8A3]'
                }`}
              >
                {group.label} ({group.items.length})
              </button>
            );
          })}
        </div>

        {/* Search + Counter + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="w-3.5 h-3.5 text-[#9A887B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={materialSearch}
              onChange={(e) => setMaterialSearch(e.target.value)}
              placeholder="搜材料名，如 核桃、泰迪卷、蝴蝶结、眼镜…"
              aria-label="搜索工坊材料"
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-white border border-[#E2D8C7] rounded-lg text-[#382A22] placeholder:text-[#9A887B] focus:outline-none focus:border-[#3B5847]"
            />
            {materialSearch && (
              <button
                type="button"
                onClick={() => setMaterialSearch('')}
                aria-label="清空材料搜索"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#9A887B] hover:text-[#382A22]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono tabular-nums font-medium text-[#3B5847]">
              已选 {selectedAccessories.length} / {MAX_CUSTOM_MATERIALS}
            </span>
            {selectedAccessories.length > 0 && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  manualMaterials.current = true;
                  setSelectedAccessories([]);
                  setSelectedFabricChoice(null);
                  idemKeyRef.current = generateIdempotencyKey('card');
                  haptic('light');
                }}
                className="text-[11px] text-[#8E7C6E] hover:text-[#9E3D2E] transition-colors"
              >
                清空重选
              </button>
            )}
          </div>
        </div>

        {/* Material Cards Grid */}
        <div className="max-h-[360px] space-y-4 overflow-y-auto pr-1 lg:max-h-[420px]">
          {visibleGroups.length === 0 ? (
            <p className="text-xs text-[#8E7C6E] py-4 text-center">
              没有找到匹配的材料，换个关键词或分类试试。
            </p>
          ) : (
            visibleGroups.map((group) => (
              <section key={group.category} aria-label={group.label} className="space-y-2">
                <h3 className="text-xs font-medium text-[#6E5C50]">{group.label}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {group.items.map((material) => {
                    const picked = selectedAccessories.includes(material.id);
                    return (
                      <button
                        key={material.id}
                        type="button"
                        aria-pressed={picked}
                        data-pressable="card"
                        disabled={submitting || (!picked && selectedAccessories.length >= MAX_CUSTOM_MATERIALS)}
                        onClick={() => toggleAccessory(material.id)}
                        className={`flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left transition-colors disabled:opacity-55 ${
                          picked
                            ? 'border-[#3B5847] bg-[#E8F1EB] text-[#224234]'
                            : 'border-[#E6DDD0] bg-[#FFFEFC] text-[#382A22] hover:border-[#CFC4B5]'
                        }`}
                      >
                        {material.referenceImageUrl && (
                          <img
                            src={material.referenceImageUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-11 w-11 shrink-0 rounded-lg border border-[#EFE7DC] bg-white object-contain"
                          />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-medium leading-snug truncate">
                            {material.label}
                          </span>
                          {material.material !== material.label && (
                            <span className="mt-0.5 block text-[10px] leading-snug text-[#756459] truncate">
                              {material.material}
                            </span>
                          )}
                        </span>
                        {picked && <Check className="h-3.5 w-3.5 shrink-0 text-[#3B5847]" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    );
  };

  const renderGenerateAction = () => (
    <div className="flex-1 space-y-1.5">
      <button type="submit" disabled={submitting || photoPreparing || recommending || !photoFile || selectedAccessories.length === 0}
        className="btn-capsule-primary inline-flex min-h-11 w-full items-center justify-center gap-2 px-4 text-sm font-medium disabled:opacity-55">
        <Sparkles className="h-4 w-4" aria-hidden="true" />
        {submitting ? '正在提交绘制任务…' : '生成娃娃形象'}
      </button>
      <p className="text-xs leading-relaxed text-[#6E5C50]">
        {selectedAccessories.length
          ? '按这份清单里的实物参考图生成，保存前会核对部件。'
          : '选好材料后可以生成娃娃形象。'}
      </p>
    </div>
  );

  const openSupportingQuiz = () => {
    setCompanionOpen(false);
    setPersonaToolsOpened(true);
    setScenarioOpened(true);
    setPersonaMode('scenario');
    setDesktopRightTab('persona');
    setStep(2);
    requestAnimationFrame(() => quizArea.current?.scrollIntoView({ block: 'start' }));
  };

  const openPersonaPicker = () => {
    haptic('selection');
    setCompanionOpen(false);
    setPersonaToolsOpened(true);
    setPersonaMode('manual');
    setShowAllPersonas(true);
    setDesktopRightTab('persona');
    setStep(2);
    requestAnimationFrame(() => quizArea.current?.scrollIntoView({ block: 'start' }));
  };

  const adoptScenarioRole = (id: string, materials: string[]) => {
    applyPersonaSelection(id, materials);
    if (photoRecommendation) {
      setStep(1);
      setPersonaToolsOpened(false);
      requestAnimationFrame(() => draftRef.current?.scrollIntoView({ block: 'center' }));
    }
  };

  const showWorkshopTools = !photoMbtiEnabled || personaToolsOpened || Boolean(presetPersonaId);
  const companionDialog = photoRecommendation && activePersona && (
    <PersonaChatDialog key={activePersona.id} mode="draft"
      open={companionOpen} persona={activePersona} materialIds={selectedAccessories}
      onClose={() => setCompanionOpen(false)} onRequestScenario={openSupportingQuiz} />
  );

  const renderPreparedDoll = () => {
    if (!photoRecommendation || !activePersona) return null;
    const reference = templates.find(template => template.recommendedMbti.includes(activePersona.mbti)) ??
      templates.find(template => template.recommendedMbti.some(mbti =>
        personas.find(persona => persona.mbti === mbti)?.mbtiGroup === activePersona.mbtiGroup
      )) ?? templates[0];
    const mainMaterial = selectedMaterials.find(material => material.referenceImageUrl &&
      (material.category === 'nut_body' || material.category === 'fruit_body'));
    return (
      <section ref={draftRef} aria-labelledby="doll-draft-title"
        className="space-y-4 rounded-2xl border border-[#D8E6DF] bg-[#F3F8F4] p-4">
        <div>
          <h2 id="doll-draft-title" className="font-editorial text-lg font-semibold text-[#382A22]">娃娃方案已准备</h2>
          <p className="mt-1 text-xs leading-relaxed text-[#6E5C50]">照片提供造型灵感，角色性格可以由你调整。</p>
        </div>
        <div className="grid items-start gap-3 min-[440px]:grid-cols-[6rem_minmax(0,1fr)]">
          {mainMaterial?.referenceImageUrl ? (
            <figure className="max-w-36">
              <img src={mainMaterial.referenceImageUrl} alt={mainMaterial.label}
                className="aspect-square w-full rounded-xl bg-white object-contain" />
              <figcaption className="mt-1 text-[11px] text-[#6E5C50]">{mainMaterial.label}</figcaption>
            </figure>
          ) : reference && (
            <figure className="max-w-36">
              <img src={reference.imageUrl} alt={reference.name} className="aspect-square w-full rounded-xl object-cover" />
              <figcaption className="mt-1 text-[11px] text-[#6E5C50]">工坊参考样式</figcaption>
            </figure>
          )}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#382A22]">
                {confirmedRole.current ? '已选角色' : '照片推荐'} · {activePersona.name} · {activePersona.mbti}
              </p>
              <button
                type="button"
                disabled={submitting || recommending}
                onClick={openPersonaPicker}
                className="btn-paper-soft inline-flex min-h-8 items-center gap-1.5 px-2.5 text-xs font-medium text-[#3D7267]"
              >
                <span>换一种性格</span>
              </button>
            </div>
            {(() => {
              const hair = getPersonaHairColor(activePersona.mbti);
              return (
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#DCE5DD] bg-white/90 px-2.5 py-1 text-[11.5px] text-[#382A22]">
                  <img
                    src={hair.swatchImageUrl}
                    alt={`${hair.colorName}发色线材`}
                    className="h-3.5 w-8 rounded-[3px] border border-[#D8CCB7] object-cover shrink-0"
                  />
                  <span>
                    已定发色：<strong className="font-medium text-[#2F5B4F]">{hair.colorName}</strong>
                  </span>
                </div>
              );
            })()}
            <p className="text-sm leading-relaxed text-[#524339]">{photoRecommendation.photoStyle}</p>
            <p className="text-sm leading-relaxed text-[#524339]">
              {usesSuggestedDesign
                ? photoRecommendation.dollDesign
                : buildCustomDollDesign(selectedMaterials, selectedFabricChoice)}
            </p>
          </div>
        </div>
        {usesSuggestedDesign && <p className="text-xs leading-relaxed text-[#6E5C50]">{photoRecommendation.reason}</p>}
        {selectedMaterials.length > 0 && (
          <>
            <MaterialPlanList
              materials={selectedMaterials}
              personaMbti={activePersona.mbti}
              fabricChoice={selectedFabricChoice}
              photoMatchedIds={[
                ...(photoRecommendation?.photoAccentIds ?? []),
                ...(photoRecommendation?.photoFaceId ? [photoRecommendation.photoFaceId] : []),
              ]}
              personaAccentIds={activePersona.recommendedMaterials}
              onRemove={toggleAccessory}
            />
            <PickupOrderCard
              mode="create"
              materials={selectedMaterials}
              customerName={userNickname.trim()}
              persona={activePersona}
              fabricChoice={selectedFabricChoice}
              onOrderChange={(order) => {
                activePickupOrderRef.current = order;
              }}
            />
          </>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-haspopup="dialog"
            disabled={submitting || recommending}
            onClick={() => setCompanionOpen(true)}
            className="btn-paper-soft inline-flex min-h-10 items-center gap-2 px-3 text-sm text-[#3D7267]"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />让{activePersona.name}陪你继续聊
          </button>
        </div>
        <div className="rounded-2xl border border-[#DCE5DD] bg-[#FAF7F0] p-3.5 sm:p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#DFD5C3] pb-2.5">
            <h3 className="text-xs sm:text-sm font-semibold text-[#382A22]">
              自由搭配配色与材料
            </h3>
            <span className="text-[11px] text-[#6E5C50]">
              选完配色和 1–{MAX_CUSTOM_MATERIALS} 项实材后点击下方生成
            </span>
          </div>
          {renderPaletteAndSwatchPicker()}
          <div className="border-t border-dashed border-[#DFD5C3] pt-3">
            {renderMaterialPicker()}
          </div>
        </div>
        {creationEnabled ? renderGenerateAction() : (
          <p className="text-xs text-[#6E5C50]">完整定制出图待开放</p>
        )}
      </section>
    );
  };

  const renderPortraitTools = () => (
    <div className="space-y-4">
      <PortraitCapture photoUrl={photoPreviewUrl} busy={photoPreparing || recommending || submitting}
        analyzeOnCapture={photoMbtiEnabled} onPhoto={acceptImageBlob} onClear={clearPhoto} />

      {photoError && <p role="alert" className="text-xs text-[#9E3D2E]">{photoError}</p>}
      {photoMbtiEnabled && photoFile && !photoRecommendation && (
        <div className="space-y-2">
          <button type="button" onClick={() => void analyzePhoto(photoFile)}
            disabled={photoPreparing || recommending || submitting}
            className="btn-capsule-primary inline-flex min-h-10 items-center justify-center gap-2 px-4 text-sm font-medium disabled:opacity-55">
            <Sparkles className="h-4 w-4" />
            {pendingAnalysis === 'photo' ? '正在准备娃娃方案…' : photoRecommendError ? '重试分析' : '分析这张照片'}
          </button>
          {pendingAnalysis === 'photo' ? (
            <p role="status" className="text-xs leading-relaxed text-[#6E5C50]">识别超时后会自动用这张照片再试一次。</p>
          ) : (
            <p className="text-xs leading-relaxed text-[#6E5C50]">确认后，将这张照片发送给 AI 视觉分析用于娃娃创作。</p>
          )}
          {photoRecommendError && (
            <div className="space-y-2">
              <p role="alert" className="text-xs text-[#9E3D2E]">{photoRecommendError}</p>
              {photoMbtiEnabled && (
                <button type="button" onClick={openSupportingQuiz} className="btn-paper-soft min-h-9 px-3 text-xs">
                  用情景题选角色
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderPhotoAndNickname = () => (
    <div className="space-y-4">
      <h2 className="font-editorial text-base font-semibold text-[#382A22]">参考照片与娃娃称呼</h2>
      {renderPortraitTools()}
      {/* Nickname input right below photo */}
      <div className="space-y-1.5 pt-2 border-t border-[#EFE7DC]">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="userNickname" className="text-xs font-medium text-[#382A22]">
            果壳娃娃称呼
          </label>
          <span className="text-[11px] text-[#9A887B]">绑定后自动写入角色记忆</span>
        </div>
        <input
          id="userNickname"
          type="text"
          required
          disabled={submitting}
          maxLength={32}
          value={userNickname}
          onChange={(e) => {
            setUserNickname(e.target.value);
            idemKeyRef.current = generateIdempotencyKey('card');
          }}
          placeholder="例如：小栗子 / 薄荷"
          className="w-full px-3.5 py-2.5 text-[16px] sm:text-sm bg-[#FAF7F2] border border-[#E4DBCE] rounded-xl focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#4A8276]/20 focus:border-[#4A8276] transition-colors"
        />
      </div>
      {renderPreparedDoll()}
    </div>
  );

  const renderPersonaStep = () => (
    <div ref={quizArea} className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="font-atelier-num italic text-[14px] text-[#4A8276]">02.</span>
          <h2 className="font-editorial text-base font-semibold text-[#382A22]">
            果壳娃娃人格
          </h2>
        </div>

        <div className="inline-flex items-center rounded-xl bg-[#F2ECE2] p-0.5 border border-[#E5DCCD]">
          <button
            type="button"
            onClick={() => {
              haptic('selection');
              setPersonaMode('scenario');
              setScenarioOpened(true);
            }}
            className={`px-2.5 py-1 text-[11.5px] font-medium rounded-lg transition-colors whitespace-nowrap ${
              personaMode === 'scenario'
                ? 'bg-white text-[#2C6155] shadow-xs'
                : 'text-[#7D6C5F] hover:text-[#382A22]'
            }`}
          >
            情景测验
          </button>
          <button type="button" onClick={() => { setRecommendError(null); setPersonaMode('quiz'); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${personaMode === 'quiz' ? 'bg-white text-[#382A22]' : 'text-[#7D6C5F]'}`}>
            4 题快测
          </button>
          <button
            type="button"
            onClick={() => {
              haptic('selection');
              setPersonaMode('manual');
            }}
            className={`px-2.5 py-1 text-[11.5px] font-medium rounded-lg transition-colors whitespace-nowrap ${
              personaMode === 'manual'
                ? 'bg-white text-[#2C6155] shadow-xs'
                : 'text-[#7D6C5F] hover:text-[#382A22]'
            }`}
          >
            直接选 16 型
          </button>
        </div>
      </div>

      {/* Keep interview progress when switching tabs after opening it. */}
      <div className={personaMode === 'scenario' ? 'block space-y-3' : 'hidden'}>
        {scenarioOpened && <MbtiScenarioPanel quiz={scenarioQuiz} appliedId={confirmedRole.current} onApplyPersona={adoptScenarioRole} />}
      </div>

      {personaMode === 'quiz' && (
        <section className="space-y-3">
          {QUIZ_QUESTIONS.map(({ key, text, options }) => (
            <fieldset key={key} className="rounded-xl border border-[#E6DDD0] bg-[#FFFDF9] px-3 py-2">
              <legend className="px-1 text-xs font-medium text-[#382A22]">{text}</legend>
              <div className="flex flex-wrap gap-2">
                {options.map(([value, label]) => (
                  <label key={value} className="flex items-center gap-1.5 px-1 py-1 text-xs text-[#6E5C50]">
                    <input type="radio" name={`personality-${key}`} value={value} checked={quizAnswers[key] === value}
                      disabled={quizScoring} onChange={() => { setRecommendation(null); setQuizAnswers(current => ({ ...current, [key]: value })); }} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <button type="button" className="btn-ink-tinted px-4 py-2 text-xs"
            disabled={recommending || Object.keys(quizAnswers).length !== QUIZ_QUESTIONS.length}
            onClick={() => void scoreQuickQuiz()}>
            {recommending ? '分析中…' : '查看推荐人格'}
          </button>
          {recommendError && <p role="alert" className="text-xs text-[#9E3D2E]">{recommendError}</p>}
          {recommendation && <p className="text-sm text-[#382A22]"><strong>{recommendation.primaryMbti}</strong> {recommendation.reason}</p>}
        </section>
      )}

      {personaMode === 'manual' && (
        <div className="space-y-3.5">
          <div className="p-3 rounded-2xl bg-[#F7F3EB]/90 border border-[#E6DDD0] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#382A22]">
                选择喜欢的娃娃性格 · 选完即确定头发颜色
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    haptic('selection');
                    setShowAllPersonas((v) => !v);
                  }}
                  className="text-xs font-medium btn-icon-ghost text-[#4A8276] whitespace-nowrap"
                >
                  {showAllPersonas ? '收起精选 4 型' : `全部 ${personas.length} 型`}
                </button>
              </div>
            </div>

            {recommendError && (
              <p className="text-[11.5px] text-[#9E3D2E] bg-[#FDF2F0] border border-[#E5B8B0] rounded-lg px-2.5 py-1.5">
                {recommendError}
              </p>
            )}

            {recommendation && (
              <div className="p-3 rounded-xl bg-[#FFFDF9] border border-[#C6E1D9] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-mono font-bold text-[#2D6458] bg-[#E8F4F0] px-2 py-0.5 rounded-md">
                      问答推荐 {recommendation.primaryMbti}
                    </span>
                    {recommendation.keywords.map((kw) => (
                      <span
                        key={kw}
                        className="text-[11px] text-[#6E5C50] bg-[#F7F2E8] px-2 py-0.5 rounded-md"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                  {recommendation.alternateMbtis.length > 0 && (
                    <div className="flex items-center gap-1 text-[11px] text-[#8E7C6E]">
                      <span>备选:</span>
                      {recommendation.alternateMbtis.map((alt) => (
                        <button
                          key={alt}
                          type="button"
                          onClick={() => applyPersonaSelection(alt)}
                          className="font-mono text-[#4A8276] hover:underline px-1"
                        >
                          {alt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-[11.5px] text-[#524339] leading-relaxed">{recommendation.reason}</p>
              </div>
            )}
          </div>

          {loadingInit ? (
            <WatercolorPersonaGridSkeleton count={4} />
          ) : (
            <div
              className={`grid gap-2.5 ${
                showAllPersonas ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2'
              }`}
            >
              {visiblePersonas.map((p) => {
                const selected = p.id === personaId;
                const hair = getPersonaHairColor(p.mbti);
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-pressable="card"
                    onClick={() => applyPersonaSelection(p.id)}
                    className={`text-left rounded-2xl border transition-all ${
                      showAllPersonas ? 'p-2.5' : 'p-3.5'
                    } ${
                      selected
                        ? 'border-[#4A8276] specimen-stage-0 shadow-[0_6px_18px_-8px_rgba(74,130,118,0.3)]'
                        : 'border-[#E8DFD2] bg-[#FFFDF9] hover:border-[#CFC4B5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-mono font-semibold text-[#3D7267]">
                        {p.mbti}
                      </span>
                      {selected && <Check className="w-3.5 h-3.5 text-[#3D7267]" strokeWidth={2.4} />}
                    </div>
                    <div className="font-editorial text-[13.5px] font-semibold text-[#382A22] mt-0.5 truncate">
                      {p.name}
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <img
                        src={hair.swatchImageUrl}
                        alt={`${hair.colorName}毛线发色`}
                        className="h-3.5 w-8 rounded-[4px] border border-[#D8CCB7] object-cover shrink-0"
                        loading="lazy"
                      />
                      <span className="text-[10.5px] text-[#5B4B3E] truncate">
                        {hair.colorName}发色
                      </span>
                    </div>
                    {!showAllPersonas && (
                      <p className="text-[11px] text-[#6E5C50] mt-1 line-clamp-2 leading-snug">
                        {p.tagline}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activePersona && (
        <div className="space-y-2">
          {(() => {
            const hair = getPersonaHairColor(activePersona.mbti);
            return (
              <div className="rounded-xl border border-[#C6E1D9] bg-[#F2F8F5] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#2B533F]">
                <div className="flex items-center gap-2 min-w-0">
                  <img
                    src={hair.swatchImageUrl}
                    alt={`${hair.colorName}发色线材`}
                    className="h-5 w-12 rounded-[5px] border border-[#B8CEBA] object-cover shrink-0"
                  />
                  <span>
                    已确定头发颜色：<strong>{hair.colorName}</strong>（{activePersona.mbti} · {hair.trait}）
                  </span>
                </div>
                <span className="font-mono text-[10.5px] text-[#4A8276] shrink-0">线材色卡 #{hair.code}</span>
              </div>
            );
          })()}
          <blockquote className="atelier-pullquote px-3.5 py-2.5 text-[12px] text-[#6E5C50] leading-relaxed">
            <span className="font-medium text-[#382A22]">
              当前娃娃 {activePersona.mbti} · {activePersona.name} 开场白：
            </span>
            “{activePersona.openingLine}”
          </blockquote>
          {activePersona.cognitiveAxis && (
            <div className="px-3 py-2 rounded-xl studio-inset text-[11px] text-[#6E5C50] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono text-[#3D7267] font-medium">
                {activePersona.cognitiveAxis}
              </span>
              <span aria-hidden="true">·</span>
              <span className="line-clamp-1">{activePersona.materialHint}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderAccessoriesStep = () => (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="font-atelier-num italic text-[14px] text-[#4A8276]">03.</span>
          <h2 className="font-editorial text-base font-semibold text-[#382A22]">
            工坊材料与配色（最多 {MAX_CUSTOM_MATERIALS} 项）
          </h2>
        </div>
        <div className="flex items-center gap-2.5">
          {activePersona?.recommendedMaterials?.some(id => accessories.some(material => material.id === id)) && (
            <button
              type="button"
              onClick={applyRecommendedMaterials}
              className="text-[11.5px] font-medium text-[#4A8276] hover:underline whitespace-nowrap"
            >
              套用 {activePersona.mbti} 推荐搭配
            </button>
          )}
          <span className="text-xs font-mono tabular-nums text-[#4A8276] font-medium">
            已选 {selectedAccessories.length} / {MAX_CUSTOM_MATERIALS}
          </span>
        </div>
      </div>

      <p className="text-[11.5px] text-[#8E7C6E] leading-relaxed">
        先挑布料配色或主题预设，再自由增减实材，全部作为娃娃造型的严格参考。
      </p>

      <div className="rounded-xl border border-[#E6DDD0] bg-[#FAF7F0] p-3">
        {renderPaletteAndSwatchPicker()}
      </div>

      {renderMaterialPicker()}

      {(!photoRecommendation || !isDesktop) && selectedMaterials.length > 0 && (
        <>
          <MaterialPlanList
            materials={selectedMaterials}
            personaMbti={activePersona?.mbti}
            fabricChoice={selectedFabricChoice}
            photoMatchedIds={[
              ...(photoRecommendation?.photoAccentIds ?? []),
              ...(photoRecommendation?.photoFaceId ? [photoRecommendation.photoFaceId] : []),
            ]}
            personaAccentIds={activePersona?.recommendedMaterials}
            onRemove={toggleAccessory}
          />
          <PickupOrderCard
            mode="create"
            materials={selectedMaterials}
            customerName={userNickname.trim()}
            persona={activePersona}
            fabricChoice={selectedFabricChoice}
            onOrderChange={(order) => {
              activePickupOrderRef.current = order;
            }}
          />
        </>
      )}

      {/* Compact Configuration Summary */}
      <div className="p-3 rounded-xl studio-inset flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-[#6E5C50]">
        <span>
          照片：
          <strong className={photoFile ? 'text-[#4A8276]' : 'text-[#B84A39]'}>
            {photoFile ? '已选取' : '待选取'}
          </strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          称呼：<strong className="text-[#382A22]">{userNickname.trim() || '未填写'}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          人格：<strong className="font-mono text-[#4A8276]">{activePersona?.mbti || '-'}</strong>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          材料：<strong className="text-[#382A22]">{selectedAccessories.length} 项</strong>
        </span>
      </div>
    </div>
  );

  if (loadingInit) {
    return <div role="status" className="mx-auto max-w-2xl p-6 text-sm text-[#E6EFE4]">正在加载工坊…</div>;
  }

  if (!creationEnabled || loadError) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
        <section className="studio-card space-y-2 rounded-[10px] p-5">
          <h1 className="font-editorial text-xl font-semibold text-[#382A22]">
            {loadError ? '定制工坊暂时不可用' : photoMbtiEnabled ? '拍照准备娃娃' : '照片定制 · 待开放'}
          </h1>
          {loadError
            ? <p role="alert" className="text-sm text-[#6E5C50]">{loadError}</p>
            : <p className="text-sm text-[#6E5C50]">
                {photoMbtiEnabled ? '在设备上实时取景，拍好照片就能查看娃娃方案和备料清单。' : '可以先测果壳娃娃人格，或去图鉴和示例娃娃聊天。'}
              </p>}
          <Link to="/plaza" className="inline-block text-sm font-medium text-[#3D7267]">逛果壳图鉴</Link>
        </section>
        {!loadError && photoMbtiEnabled && (
          <section className="studio-card space-y-4 rounded-[10px] p-4 sm:p-5">
            {renderPortraitTools()}
            {renderPreparedDoll()}
          </section>
        )}
        {!loadError && !photoRecommendation && (
          <details className="studio-card space-y-3 rounded-[10px] p-4 sm:p-5">
            <summary className="cursor-pointer text-sm font-medium text-[#3D7267]">工坊材料图册</summary>
            {renderMaterialPicker()}
          </details>
        )}
        {!loadError && showWorkshopTools && <section className="studio-card rounded-[10px] p-5">{renderPersonaStep()}</section>}
        {companionDialog}
      </div>
    );
  }

  return (
    <div className="max-w-[1160px] mx-auto px-3.5 sm:px-8 py-3 sm:py-6 space-y-3.5 sm:space-y-5">
      {pendingNfcAlias && (
        <div className="rounded-[12px] border border-[#9BB99E] bg-[#EEF5EC] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#2B533F] shadow-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Radio className="w-4 h-4 shrink-0 text-[#3B6D54]" />
            <span className="truncate">
              已感应新果壳 NFC 卡（<strong className="font-mono">{pendingNfcAlias}</strong>）· 完成定制并起名后将自动绑定此卡
            </span>
          </div>
          <button
            type="button"
            onClick={handleClearPendingNfc}
            className="text-[11px] font-medium text-[#4F6C5D] hover:text-[#213E30] underline underline-offset-2 shrink-0"
          >
            取消关联
          </button>
        </div>
      )}
      {/* Mobile Native 3-Step Segmented Wizard Bar (lg:hidden) */}
      {showWorkshopTools && <div className="lg:hidden ios-segmented grid grid-cols-3">
        {(
          [
            { key: 1 as const, label: '1 照片称呼', done: step1Done },
            { key: 2 as const, label: '2 人格设定', done: Boolean(activePersona) },
            { key: 3 as const, label: '3 材料生成', done: selectedAccessories.length > 0 },
          ] as const
        ).map((item) => {
          const active = step === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                haptic('selection');
                setStep(item.key);
              }}
              className={`relative py-2 px-2 text-[12px] font-medium rounded-[10px] transition-colors whitespace-nowrap ${
                active ? 'text-[#382A22]' : 'text-[#7D6C5F]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="create-step-thumb"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 ios-segmented-thumb"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1">
                <span>{item.label}</span>
                {item.done && item.key < step && (
                  <Check className="w-3 h-3 text-[#4A8276]" strokeWidth={2.5} />
                )}
              </span>
            </button>
          );
        })}
      </div>}

      <form onSubmit={handleSubmit}>
        {/* Mobile One-Screen Step Card (rendered only on <1024px so AI Guide mounts once & preserves progress) */}
        {!isDesktop && (
          <div className="studio-card rounded-[10px] p-4 space-y-4">
            {(step === 1 || !showWorkshopTools) && renderPhotoAndNickname()}
            {showWorkshopTools && <div className={step === 2 ? 'block' : 'hidden'}>{renderPersonaStep()}</div>}
            {showWorkshopTools && <div className={step === 3 ? 'block' : 'hidden'}>{renderAccessoriesStep()}</div>}

            {submitError && (
              <div role="alert" className="p-3 rounded-xl border border-[#E5B8B0] bg-[#FDF2F0] text-xs text-[#9E3D2E]">
                {submitError}
              </div>
            )}

            {showWorkshopTools && <div className="pt-3 border-t border-[#EFE7DC] flex items-center justify-between gap-2.5">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    haptic('selection');
                    setStep((s) => (s > 1 ? ((s - 1) as WizardStep) : s));
                  }}
                  className="inline-flex items-center justify-center gap-1 px-4 py-2 text-xs font-medium btn-paper-soft whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>上一步</span>
                </button>
              ) : (
                <span className="text-[11px] text-[#9A887B]">共 3 步</span>
              )}

              {step < 3 ? (
                <button
                  type="button"
                  onClick={() => {
                    haptic('light');
                    setStep((s) => (s < 3 ? ((s + 1) as WizardStep) : s));
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-[13px] font-medium btn-ink-tinted whitespace-nowrap"
                >
                  <span>{step === 1 ? '下一步 · 选性格' : '下一步 · 挑材料'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                renderGenerateAction()
              )}
            </div>}
          </div>
        )}

        {/* Desktop Compact Single-Screen 2-Column Studio (rendered only on >=1024px) */}
        {isDesktop && (
          <div className={showWorkshopTools ? 'grid grid-cols-12 gap-6 items-start' : 'mx-auto max-w-3xl'}>
            <section className="col-span-5 studio-card rounded-[10px] p-6 space-y-5">
              {renderPhotoAndNickname()}
              {submitError && (
                <div role="alert" className="p-3 rounded-xl border border-[#E5B8B0] bg-[#FDF2F0] text-xs text-[#9E3D2E]">
                  {submitError}
                </div>
              )}
              {!photoRecommendation && showWorkshopTools && renderGenerateAction()}
            </section>

            {showWorkshopTools && <section className="col-span-7 studio-card rounded-[10px] p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 border-b border-[#EFE7DC] pb-4">
                <div>
                  <h1 className="font-editorial text-xl font-semibold text-[#382A22]">
                    定制专属果壳娃娃
                  </h1>
                  <p className="text-xs text-[#9A887B] mt-0.5">
                    选择娃娃的性格和工坊材料，生成专属形象。
                  </p>
                </div>
                <div className="ios-segmented grid grid-cols-2 w-[240px] shrink-0">
                  {(
                    [
                      { key: 'persona', label: `人格 (${activePersona?.mbti || 'MBTI'})` },
                      { key: 'accessories', label: `材料 (${selectedAccessories.length}/${MAX_CUSTOM_MATERIALS})` },
                    ] as const
                  ).map((t) => {
                    const active = desktopRightTab === t.key;
                    return (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                          haptic('selection');
                          setDesktopRightTab(t.key);
                        }}
                        className={`relative py-1.5 px-2.5 text-xs font-medium rounded-[10px] transition-colors whitespace-nowrap ${
                          active ? 'text-[#382A22]' : 'text-[#7D6C5F]'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="desktop-create-tab"
                            transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                            className="absolute inset-0 ios-segmented-thumb"
                          />
                        )}
                        <span className="relative z-10">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={desktopRightTab === 'persona' ? 'block' : 'hidden'}>
                {renderPersonaStep()}
              </div>
              <div className={desktopRightTab === 'accessories' ? 'block' : 'hidden'}>
                {renderAccessoriesStep()}
              </div>
            </section>}
          </div>
        )}
      </form>
      {companionDialog}
    </div>
  );
}
