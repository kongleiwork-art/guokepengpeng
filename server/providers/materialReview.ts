import { dollMaterialPart } from '../../src/lib/materialCategories.ts';
import { config } from '../config.ts';
import { MATERIAL_PACK_BY_ID, materialConstructionHint } from '../data/materialPack.ts';
import { readMaterialArtwork, resolveLocalAssetFile } from '../utils/assetFiles.ts';
import type { MaterialRecord } from '../db.ts';
import { requestOpenAIJson } from './openai.ts';

function materialReviewUnavailable() {
  return Object.assign(new Error('暂时无法完成材料核对，请稍后重试'), { code: 'MATERIAL_REVIEW_UNAVAILABLE' });
}

export async function verifyGeneratedMaterials(
  image: { bytes: Buffer; mimeType: string },
  materials: MaterialRecord[],
  dollDesign?: string,
): Promise<void> {
  const materialList = materials.map(({ id, label, category, visualHint }) => {
    return `- ${label}（${dollMaterialPart({ id, category }, materials)}）。${visualHint}。${materialConstructionHint(id, dollDesign)}`;
  }).join('\n');
  let review: { matches?: unknown; unmatchedParts?: unknown };
  try {
    const { default: sharp } = await import('sharp');
    const preview = await sharp(image.bytes, { limitInputPixels: 16_777_216 })
      .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 80 })
      .toBuffer();
    const tile = 144;
    const columns = Math.min(materials.length, materials.length <= 4 ? 2 : 3);
    const thumbnails = await Promise.all(materials.map(async (item, index) => {
      const url = MATERIAL_PACK_BY_ID.get(item.id)?.referenceImageUrl;
      const file = url && resolveLocalAssetFile(url);
      if (!file) throw materialReviewUnavailable();
      const artwork = await readMaterialArtwork(item.id, file.absPath, dollDesign);
      const input = await sharp(artwork).resize(tile, tile, { fit: 'contain', background: '#ffffff' }).png().toBuffer();
      return { input, left: index % columns * tile, top: Math.floor(index / columns) * tile };
    }));
    const reference = await sharp({ create: { width: columns * tile, height: Math.ceil(materials.length / columns) * tile,
      channels: 3, background: '#ffffff' } }).composite(thumbnails).jpeg({ quality: 75 }).toBuffer();
    review = await requestOpenAIJson(
      '你负责日系 Zakka 水彩彩铅风格果壳娃娃的成品材料验收（仅核对核心材质与主风格）。第一幅图是手绘成品娃娃，第二幅是清单实材参考图册（按清单顺序从左至右逐行排列）。' +
        '只核对核心大问题（仅以下情况才判 matches=false）：' +
        '1) 核心大壳/发丝/布料完全缺失（例如既未出现半碗木橘大壳帽冠或底座轮廓，也完全没有核心配饰，或完全未见选定的发丝/布料）；' +
        '2) 布样主色或花纹明显用错（如明确指定纯色素布却画成大花印花布，或色系完全南辕北辙）；' +
        '3) 明显变成粗黑卡通贴纸描边或大面积非水彩彩铅画风；' +
        '4) 画面中出现清单外的大件手持道具、多余小动物、背景摆件或文字水印。' +
        '重要放行原则：' +
        '- 半碗木橘壳（进口/国产）作为 5–6cm 钟形大壳帽冠或躯干底座时，允许严格按工坊图鉴造型用所选布料衣裙/披肩温暖包裹装饰，切勿误判“布裙遮住了果壳”或“主壳缺失”。' +
        '- 切勿数具体段数、根数或片数：毛线/发丝自然聚成蓬松卷发团即可通过；果壳做帽檐或身躯轮廓符合图鉴造型即可，不要纠结“多一片还是少几段”。' +
        '- 毛线卷发颜色已按所选人格对应发色卡统一锁定（例如象牙白、浅天蓝、向日葵黄、丁香紫、炭黑等），不必照搬多色毛线参考图册里的杂色，只要呈现自然蓬松毛线卷发质感即可放行。' +
        '- 允许并保留工坊图鉴娃娃的经典手作细节（浅木色小圆脸、淡腮红与雀斑、手缝明线与蕾丝衣边、小木扣、领口或帽檐细麻绳结/小蝴蝶结、垂坠麻绳小脚），勿将这些基础收口与服化小配件判为多余部件；也忽略实材参考图中偶现的非本类杂物（如泰迪熊、连衣裙、娃娃头、苔藓小屋或蘑菇）。' +
        '只返回 JSON，含 matches（布尔值）和 unmatchedParts（若 matches=true 必须返回空数组 []；若 matches=false 列出最多三条简短关键缺陷）。',
      [
        { type: 'text', text: materialList },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${preview.toString('base64')}`, detail: 'low' } },
        { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${reference.toString('base64')}`, detail: 'low' } },
      ],
      // Comparing the swatches and the finished piece also uses reasoning tokens before the short verdict.
      { model: config.visionModel, label: '材料核对', maxTokens: 3000, attemptTimeoutsMs: [28_000, 39_000] },
    );
  } catch (error: unknown) {
    console.warn('[image] material review failed', (error as { code?: string })?.code);
    throw materialReviewUnavailable();
  }

  if (typeof review.matches !== 'boolean' || !Array.isArray(review.unmatchedParts) ||
      review.unmatchedParts.some(part => typeof part !== 'string')) {
    throw materialReviewUnavailable();
  }
  if (!review.matches || review.unmatchedParts.length > 0) {
    const parts = review.unmatchedParts.map(part => part.trim().slice(0, 35)).filter(Boolean).slice(0, 3);
    const message = parts.length ? `成品与备料清单有出入（${parts.join('、')}）` : '这次生成的娃娃部件和选材不一致，请重试或调整选材';
    throw Object.assign(new Error(message), { code: 'MATERIAL_MISMATCH' });
  }
}
