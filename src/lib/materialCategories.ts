import type { AccessoryOption, MaterialCategory } from './types.ts';

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  nut_body: '果壳',
  fruit_body: '果实',
  fabric_outfit: '布料',
  yarn_hair: '毛线',
  marine_charm: '海洋饰件',
  hardware_charm: '辅料',
  dried_botanical: '干花与植物',
};

const PART_BY_CATEGORY: Record<MaterialCategory, string> = {
  nut_body: '壳体',
  fruit_body: '果实部件',
  fabric_outfit: '服饰',
  yarn_hair: '发饰',
  marine_charm: '饰件',
  hardware_charm: '配件',
  dried_botanical: '点缀',
};

// Primary large 5-6cm half-bowl shells (A05/A06) used as default workshop doll bodies.
export const PRIMARY_BODY_SHELL_IDS = ['kit_half_bowl', 'kit_plant_bowl'] as const;

// Hard nut-shell & fruit bodies picked by the workshop's robotic arm (Feishu A-zone A01-A09).
export const ROBOTIC_ARM_BODY_SHELL_IDS = [
  'kit_large_pod',
  'kit_water_bell',
  'kit_panji',
  'kit_doll_blank',
  'kit_half_bowl',
  'kit_plant_bowl',
  'kit_egg_shell',
  'kit_peace_bean',
  'kit_pear_shell',
] as const;

// Smaller dried shells that can still serve as a doll's body/head base.
const SMALL_BODY_SHELL_IDS = ['kit_capped_acorn', 'kit_football_acorn', 'kit_pala'] as const;

const DOLL_BODY_SHELL_SET = new Set<string>([...ROBOTIC_ARM_BODY_SHELL_IDS, ...SMALL_BODY_SHELL_IDS]);

const PART_BY_MATERIAL: Record<string, string> = {
  kit_pear_shell: '主体（身体）',
  kit_large_pod: '主体（身体）',
  kit_peace_bean: '主体（身体）',
  kit_doll_blank: '果壳身体主体',
  kit_panji: '果壳身体主体',
  kit_water_bell: '果壳身体主体',
  kit_egg_shell: '果壳身体主体',
  kit_half_bowl: '果壳身体主体',
  kit_plant_bowl: '果壳身体主体',
  kit_pala: '头部或身体',
  kit_capped_acorn: '头部或身体',
  kit_football_acorn: '头部或身体',
  kit_walnut: '身体',
  kit_ring_cup: '帽子或脚丫',
  kit_five_eye_fruit: '手脚部件',
  kit_soap_bean: '手脚部件',
  kit_mini_acorn: '手脚部件',
  kit_rangoon_creeper: '手脚或装饰',
  kit_soap_pod: '手脚部件',
  kit_red_sword_bean: '手脚部件',
  kit_cross_fruit: '装饰或鼻尖',
  kit_eucalyptus: '帽子或装饰',
  kit_mini_pumpkin: '帽子或装饰',
  kit_citrus: '自然装饰',
  kit_camphor_slice: '帽檐或底座',
  kit_wood_vine_slice: '帽檐或装饰',
  kit_tie_dye_wood_slice: '花帽或裙摆点缀',
  kit_teddy_wig: '卷曲头发',
  kit_teddy_wool: '蓬松卷发',
  kit_mixed_yarn: '混色发丝',
  kit_mohair_silk: '柔软发丝',
  kit_organza_mesh: '薄纱衣片',
  kit_cloud_cotton: '围巾或衣片',
  kit_green_gauze: '单层围布',
  kit_satin_gradient: '单层围布',
  kit_fabric_pieces: '单层围布',
  kit_fabric_scraps: '拼布片',
  kit_waxed_cord: '系带',
  kit_suede_cord: '系带',
  kit_hemp_twine: '左右绳臂（各一段）',
  kit_toy_eyes_nose: '眼睛和鼻子',
  kit_resin_eyes: '眼睛',
  kit_resin_glasses: '眼镜',
  kit_coconut_buttons: '纽扣',
  kit_animal_buttons: '纽扣或木片装饰',
  kit_screw_eyes: '挂环',
  kit_leaf_vine: '藤蔓装饰',
  kit_moss_mat: '苔藓点缀',
};

export function materialPart(id: string, category: MaterialCategory = 'hardware_charm'): string {
  return Object.hasOwn(PART_BY_MATERIAL, id) ? PART_BY_MATERIAL[id] : PART_BY_CATEGORY[category];
}

export const PHOTO_MOTIF_TOKENS = [
  'glasses',
  'pumpkin',
  'hat',
  'bow',
  'floral',
  'botanical',
  'citrus',
  'ocean',
  'animal',
  'vintage',
  'wood',
  'googly',
] as const;

const BOW_IDS = new Set([
  'kit_check_bows',
  'kit_color_check_bows',
  'kit_matte_bows',
  'kit_warm_bows',
  'kit_mini_bows',
]);

export function resolvePhotoMotifMaterials(
  motifs: readonly string[],
  styleKey: string,
  palette: string,
  stock: Pick<AccessoryOption, 'id' | 'category'>[],
): { accentIds: string[]; faceId?: string } {
  const inStockIds = new Set(stock.map((item) => item.id));
  const pickBow = () => {
    if (palette === 'dark' || styleKey === 'simple') return 'kit_matte_bows';
    if (styleKey === 'playful') return 'kit_color_check_bows';
    if (styleKey === 'elegant' || palette === 'pastel') return 'kit_mini_bows';
    if (styleKey === 'natural') return 'kit_check_bows';
    return 'kit_warm_bows';
  };
  const pickOcean = () => {
    if (styleKey === 'elegant') return 'kit_micro_shells';
    if (styleKey === 'playful') return 'kit_starfish_bead';
    return 'kit_sea_decor';
  };

  const accentIds: string[] = [];
  let hasBow = false;
  let faceId: string | undefined;

  for (const raw of motifs) {
    const token = raw.trim().toLowerCase();
    if (token === 'googly') {
      if (inStockIds.has('kit_resin_eyes')) faceId = 'kit_resin_eyes';
      continue;
    }
    let mapped: string | undefined;
    switch (token) {
      case 'glasses':
        mapped = 'kit_resin_glasses';
        break;
      case 'pumpkin':
        mapped = 'kit_mini_pumpkin';
        break;
      case 'hat':
        mapped = palette === 'dark' ? 'kit_matte_bows' : 'kit_ring_cup';
        break;
      case 'bow':
        mapped = pickBow();
        break;
      case 'floral':
        mapped = 'kit_tie_dye_wood_slice';
        break;
      case 'botanical':
        mapped = styleKey === 'natural' ? 'kit_eucalyptus' : 'kit_leaf_vine';
        break;
      case 'citrus':
        mapped = 'kit_citrus';
        break;
      case 'ocean':
        mapped = pickOcean();
        break;
      case 'animal':
        mapped = 'kit_animal_buttons';
        break;
      case 'vintage':
        mapped = 'kit_coconut_buttons';
        break;
      case 'wood':
        mapped = 'kit_camphor_slice';
        break;
      default:
        break;
    }
    if (!mapped || !inStockIds.has(mapped) || accentIds.includes(mapped)) continue;
    if (accentIds.length >= 2) continue;
    if (BOW_IDS.has(mapped)) {
      if (hasBow) continue;
      hasBow = true;
    }
    accentIds.push(mapped);
  }

  return { accentIds, faceId };
}

export function isDollBodyMaterial(material: Pick<AccessoryOption, 'id' | 'category'>): boolean {
  return DOLL_BODY_SHELL_SET.has(material.id);
}

const isFaceMaterial = (item: { id: string }) =>
  item.id === 'kit_toy_eyes_nose' || item.id === 'kit_resin_eyes';

export function recommendedMaterialIds(
  preferredIds: readonly string[] | undefined,
  materials: Pick<AccessoryOption, 'id' | 'category'>[],
  maxDetails = 2,
): string[] {
  const preferred = (preferredIds ?? []).flatMap(id => {
    const material = materials.find(item => item.id === id);
    return material ? [material] : [];
  });
  const body = preferred.find(isDollBodyMaterial) ??
    materials.find(item => item.id === 'kit_half_bowl') ??
    materials.find(item => item.id === 'kit_plant_bowl') ??
    materials.find(isDollBodyMaterial);
  const fabric = preferred.find(item => item.category === 'fabric_outfit') ??
    materials.find(item => item.id === 'kit_cloud_cotton') ?? materials.find(item => item.category === 'fabric_outfit');
  const hair = preferred.find(item => item.category === 'yarn_hair') ??
    materials.find(item => item.id === 'kit_teddy_wool') ?? materials.find(item => item.category === 'yarn_hair');

  const details: Pick<AccessoryOption, 'id' | 'category'>[] = [];
  let hasBow = false;
  for (const item of preferred) {
    if (isDollBodyMaterial(item) || isFaceMaterial(item) || item.category === 'fabric_outfit' || item.category === 'yarn_hair') {
      continue;
    }
    if (details.some(existing => existing.id === item.id)) continue;
    if (BOW_IDS.has(item.id)) {
      if (hasBow) continue;
      hasBow = true;
    }
    details.push(item);
    if (details.length >= maxDetails) break;
  }
  if (details.length === 0) {
    const fallback = materials.find(item => item.id === 'kit_hemp_twine');
    if (fallback) details.push(fallback);
  }

  const face = preferred.find(isFaceMaterial) ??
    materials.find(item => item.id === 'kit_toy_eyes_nose') ??
    materials.find(isFaceMaterial);
  return [...new Set([body, fabric, hair, ...details, face].flatMap(item => item ? [item.id] : []))];
}

export function dollMaterialPart(item: Pick<AccessoryOption, 'id' | 'category'>, plan: Pick<AccessoryOption, 'id' | 'category'>[]) {
  if (isDollBodyMaterial(item) && plan.filter(isDollBodyMaterial).length === 1) return '娃娃主体';
  return materialPart(item.id, item.category);
}

export function describeDollMaterials(materials: AccessoryOption[]): string {
  return materials.map(item => item.label + '做' + dollMaterialPart(item, materials)).join('，') + (materials.length ? '。' : '');
}

export function composePhotoMaterials(
  roleKit: readonly string[],
  photoFabricId: string | undefined,
  stock: AccessoryOption[],
  variant?: string,
  photoAccentIds: readonly string[] = [],
  photoFaceId?: string,
) {
  const fabric = stock.find(item => item.id === photoFabricId && item.category === 'fabric_outfit');
  const face = photoFaceId ? stock.find(item => item.id === photoFaceId && isFaceMaterial(item)) : undefined;
  const stockAccents = photoAccentIds.filter((id) => {
    const item = stock.find((entry) => entry.id === id);
    return item && !isDollBodyMaterial(item) && !isFaceMaterial(item) && item.category !== 'fabric_outfit' && item.category !== 'yarn_hair';
  });

  const baseBodyAndHair = roleKit.filter((id) => {
    const item = stock.find((entry) => entry.id === id);
    return item && (isDollBodyMaterial(item) || item.category === 'yarn_hair');
  });
  const baseDetailsAndFace = roleKit.filter((id) => {
    const item = stock.find((entry) => entry.id === id);
    return item && !isDollBodyMaterial(item) && item.category !== 'fabric_outfit' && item.category !== 'yarn_hair' && (!face || !isFaceMaterial(item));
  });

  const preferred = [
    ...baseBodyAndHair,
    ...(fabric ? [fabric.id] : roleKit.filter(id => stock.find(e => e.id === id)?.category === 'fabric_outfit')),
    ...stockAccents,
    ...baseDetailsAndFace,
    ...(face ? [face.id] : []),
  ];

  const suggestedMaterialIds = recommendedMaterialIds(preferred, stock, 2);
  const usedPhotoAccents = stockAccents.filter(id => suggestedMaterialIds.includes(id));
  const materialPlan = suggestedMaterialIds.map(id => stock.find(item => item.id === id)!);
  const fabricNote = fabric && variant && suggestedMaterialIds.includes(fabric.id) ? fabric.label + '选' + variant + '。' : '';
  return {
    suggestedMaterialIds,
    materialPlan,
    dollDesign: describeDollMaterials(materialPlan) + fabricNote,
    photoAccentIds: usedPhotoAccents,
    photoFaceId: face && suggestedMaterialIds.includes(face.id) ? face.id : undefined,
  };
}
