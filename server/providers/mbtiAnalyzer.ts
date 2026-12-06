import { isDedicatedVisionConfigured, isPhotoMbtiEnabled } from '../config.ts';
import { requestVisionJson } from './stepfun.ts';
import { PALETTE_FABRICS } from '../data/materialPack.ts';
import { PERSONA_SEEDS } from '../data/seed.ts';
import type { MaterialRecord } from '../db.ts';
import { composePhotoMaterials, isDollBodyMaterial, PHOTO_MOTIF_TOKENS, recommendedMaterialIds, resolvePhotoMotifMaterials } from '../../src/lib/materialCategories.ts';
import type { MbtiQuizAnswers, MbtiRecommendation } from '../../src/lib/types.ts';

export type { MbtiQuizAnswers } from '../../src/lib/types.ts';

const PHOTO_STYLES = {
  natural: { label: '自然', personas: ['ISFP', 'ISTP', 'ESTP'], materials: ['kit_plant_bowl', 'kit_green_gauze', 'kit_hemp_twine'] },
  soft: { label: '柔和', personas: ['INFP', 'ISFJ', 'INFJ'], materials: ['kit_half_bowl', 'kit_cloud_cotton', 'kit_teddy_wool'] },
  playful: { label: '俏皮', personas: ['ENFP', 'ESFP', 'ENTP'], materials: ['kit_half_bowl', 'kit_cloud_cotton', 'kit_color_check_bows'] },
  simple: { label: '利落', personas: ['INTJ', 'ISTJ', 'INTP'], materials: ['kit_plant_bowl', 'kit_fabric_pieces', 'kit_coconut_buttons'] },
  elegant: { label: '精致', personas: ['ENFJ', 'ESFJ', 'INFJ'], materials: ['kit_half_bowl', 'kit_satin_gradient', 'kit_micro_shells'] },
};

function quizType(quiz?: MbtiQuizAnswers) {
  if (!quiz) return undefined;
  const mbti = [quiz.energy, quiz.perception, quiz.judgment, quiz.lifestyle].join('');
  return PERSONA_SEEDS.find(persona => persona.mbti === mbti);
}

function invalidInput(message: string): never {
  throw Object.assign(new Error(message), { status: 400, code: 'INVALID_INPUT' });
}

export async function recommendMbti(input: {
  photoBuffer?: Buffer;
  photoMime?: string;
  quizAnswers?: MbtiQuizAnswers;
  personaId?: string;
  providerMode: 'mock' | 'cloud';
  inStockMaterials: MaterialRecord[];
}): Promise<MbtiRecommendation> {
  const { photoBuffer, photoMime, quizAnswers, personaId, inStockMaterials } = input;
  const fromQuiz = quizType(quizAnswers);
  if (!photoBuffer?.length || !photoMime) {
    if (!fromQuiz) invalidInput('请完成四道快测题后查看结果。');
    return {
      primaryMbti: fromQuiz.mbti, primaryPersonaId: fromQuiz.id,
      alternateMbtis: [
        fromQuiz.mbti.slice(0, 3) + (fromQuiz.mbti[3] === 'J' ? 'P' : 'J'),
        fromQuiz.mbti.slice(0, 2) + (fromQuiz.mbti[2] === 'T' ? 'F' : 'T') + fromQuiz.mbti[3],
      ],
      keywords: [fromQuiz.name, fromQuiz.mbti],
      reason: '按你的四项选择，娃娃角色是「' + fromQuiz.name + '」。' + fromQuiz.tagline + '。',
      suggestedMaterialIds: recommendedMaterialIds(fromQuiz.recommendedMaterials, inStockMaterials),
      source: 'quiz_rule',
    };
  }
  const dedicatedVision = isDedicatedVisionConfigured();
  if (!isPhotoMbtiEnabled() || (!dedicatedVision && input.providerMode !== 'cloud')) {
    throw Object.assign(new Error('照片推荐暂未开放，请使用情景测验或快测'), { status: 409, code: 'PHOTO_MBTI_UNAVAILABLE' });
  }
  const selected = personaId === undefined ? fromQuiz : PERSONA_SEEDS.find(persona => persona.id === personaId);
  if (personaId !== undefined && !selected) invalidInput('所选娃娃角色不存在，请重新选择。');
  if (!inStockMaterials.some(isDollBodyMaterial)) {
    throw Object.assign(new Error('工坊暂缺可作娃娃主体的果壳或果实，请稍后再试'), { status: 409, code: 'MATERIAL_SELECTION_REQUIRED' });
  }

  let analysisImageUrl = `data:${photoMime};base64,${photoBuffer.toString('base64')}`;
  if (dedicatedVision) {
    try {
      const { default: sharp } = await import('sharp');
      const normalized = await sharp(photoBuffer, { limitInputPixels: 16_777_216 })
        .rotate()
        .resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true })
        .flatten({ background: '#ffffff' })
        .jpeg({ quality: 82 })
        .toBuffer();
      analysisImageUrl = `data:image/jpeg;base64,${normalized.toString('base64')}`;
    } catch {
      // Keep original image data URL if sharp cannot decode an edge format.
    }
  }

  const roleInstruction = selected ? '' : ' 再返回 dollRole，从' +
    PERSONA_SEEDS.map(persona => persona.name).join('、') + '中任选一个作为虚构娃娃的创作角色。';
  const observation = await requestVisionJson<{ style?: unknown; photoStyle?: unknown; palette?: unknown; dollRole?: unknown; motifs?: unknown }>(
    '输入图片可以是真人照片，也可以是卡通、Q版、二次元插画、萌宠或玩偶头像。无论写实或卡通风格，都只观察画面主角可见的发型、帽饰轮廓、服饰配色与随身小元素，用于虚构手作娃娃创作。忽略背景文字与水印，勿推断真人的身份、年龄或健康。只返回 JSON。',
    [
      { type: 'text', text: '返回 style（natural 自然、soft 柔和、playful 俏皮、simple 利落、elegant 精致，选最接近的一项）、palette（服饰最接近 green、cream、dark、blue、warm（红橙）、ivory（米白）、floral（蓝黄印花）、pastel（粉彩渐变）、patterned（碎花拼布）、organza（轻透薄纱）哪一种，均不接近或看不清填 other）、motifs（数组，从 ' + PHOTO_MOTIF_TOKENS.join('、') + ' 中挑 0–2 个画面最明显的造型元素：戴眼镜选 glasses，万圣或南瓜选 pumpkin，戴帽选 hat，系蝴蝶结选 bow，花朵或木纹贴饰选 floral，绿叶苔藓植物选 botanical，柑橘柠檬选 citrus，海风贝壳海星选 ocean，小动物萌感选 animal，复古纽扣选 vintage，自然木质选 wood，搞怪逗趣眼神选 googly；没有则填 []）和 photoStyle（用 30 字以内中文描述主角可见的发型、帽饰或服饰配色，看不清的部分省略）。' + roleInstruction },
      { type: 'image_url', image_url: { url: analysisImageUrl, detail: 'low' } },
    ],
    // 两次请求和短暂退避需给 Vercel 的 60 秒 API 留出其他操作的时间。
    { maxTokens: 1280, attemptTimeoutsMs: [22_000, 32_000] },
  );

  const styleKey = typeof observation.style === 'string' ? observation.style.trim().toLowerCase() : '';
  const hasKnownStyle = Object.hasOwn(PHOTO_STYLES, styleKey);
  const style = hasKnownStyle ? PHOTO_STYLES[styleKey as keyof typeof PHOTO_STYLES] : PHOTO_STYLES.natural;
  const proposed = PERSONA_SEEDS.find(persona => persona.name === observation.dollRole);
  const primary = selected ?? proposed ?? PERSONA_SEEDS.find(persona => persona.mbti === style.personas[0])!;
  const palette = typeof observation.palette === 'string' ? observation.palette.trim().toLowerCase() : '';
  const swatch = Object.hasOwn(PALETTE_FABRICS, palette) ? PALETTE_FABRICS[palette] : undefined;
  const rawPhotoStyle = typeof observation.photoStyle === 'string' ? observation.photoStyle.trim().slice(0, 120) : '';
  if (!rawPhotoStyle && !hasKnownStyle && !swatch && !proposed) {
    throw Object.assign(new Error('照片分析返回的描述不完整，请重试'), { status: 502, code: 'PROVIDER_ERROR' });
  }
  const motifs = Array.isArray(observation.motifs)
    ? observation.motifs.filter((item): item is string => typeof item === 'string').map(item => item.trim().toLowerCase()).slice(0, 4)
    : [];
  const { accentIds: motifAccents, faceId: motifFaceId } = resolvePhotoMotifMaterials(motifs, styleKey || 'natural', palette, inStockMaterials);
  const photoStyle = rawPhotoStyle || `${style.label}感造型，搭配${swatch?.variant ?? '温柔手工配色'}`;
  const photoFabricId = swatch?.id ?? style.materials[1];
  const kit = selected || proposed ? primary.recommendedMaterials : [...style.materials, 'kit_toy_eyes_nose'];
  const { suggestedMaterialIds, dollDesign, photoAccentIds, photoFaceId } = composePhotoMaterials(
    kit,
    photoFabricId,
    inStockMaterials,
    swatch?.variant,
    motifAccents,
    motifFaceId,
  );
  const hasMatchedMotifs = photoAccentIds.length > 0 || Boolean(photoFaceId);

  return {
    primaryMbti: primary.mbti, primaryPersonaId: primary.id,
    alternateMbtis: style.personas.filter(mbti => mbti !== primary.mbti).slice(0, 2),
    keywords: [style.label, primary.name],
    reason: selected
      ? `沿用你选定的「${primary.name}」，${hasMatchedMotifs ? '按照片配色与画面特征搭配了专属布料和饰件。' : '按照片的配色搭配在库布料。'}`
      : `从${style.label}的画面取一点灵感，把娃娃设定为「${primary.name}」${hasMatchedMotifs ? '，并配好了呼应画面的特色小件' : ''}。`,
    suggestedMaterialIds,
    photoStyle,
    photoFabricId,
    photoFabricVariant: swatch?.variant,
    photoAccentIds,
    photoFaceId,
    dollDesign,
    source: 'cloud_vision',
  };
}
