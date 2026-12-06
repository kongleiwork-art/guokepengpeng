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

export function isDollBodyMaterial(material: Pick<AccessoryOption, 'id' | 'category'>): boolean {
  return DOLL_BODY_SHELL_SET.has(material.id);
}

export function recommendedMaterialIds(
  preferredIds: readonly string[] | undefined,
  materials: Pick<AccessoryOption, 'id' | 'category'>[],
): string[] {
  const preferred = (preferredIds ?? []).flatMap(id => {
    const material = materials.find(item => item.id === id);
    return material ? [material] : [];
  });
  const body = preferred.find(isDollBodyMaterial) ??
    materials.find(item => item.id === 'kit_half_bowl') ??
    materials.find(item => item.id === 'kit_plant_bowl') ??
    materials.find(isDollBodyMaterial);
  const isFace = (item: { id: string }) => item.id === 'kit_toy_eyes_nose' || item.id === 'kit_resin_eyes';
  const fabric = preferred.find(item => item.category === 'fabric_outfit') ??
    materials.find(item => item.id === 'kit_cloud_cotton') ?? materials.find(item => item.category === 'fabric_outfit');
  const hair = preferred.find(item => item.category === 'yarn_hair') ??
    materials.find(item => item.id === 'kit_teddy_wool') ?? materials.find(item => item.category === 'yarn_hair');
  const detail = preferred.find(item => !isDollBodyMaterial(item) && !isFace(item) && item.category !== 'fabric_outfit' && item.category !== 'yarn_hair') ??
    materials.find(item => item.id === 'kit_hemp_twine');
  const face = preferred.find(isFace) ?? materials.find(item => item.id === 'kit_toy_eyes_nose') ?? materials.find(isFace);
  return [...new Set([body, fabric, hair, detail, face].flatMap(item => item ? [item.id] : []))];
}

export function dollMaterialPart(item: Pick<AccessoryOption, 'id' | 'category'>, plan: Pick<AccessoryOption, 'id' | 'category'>[]) {
  if (isDollBodyMaterial(item) && plan.filter(isDollBodyMaterial).length === 1) return '娃娃主体';
  return materialPart(item.id, item.category);
}

export function describeDollMaterials(materials: AccessoryOption[]): string {
  return materials.map(item => item.label + '做' + dollMaterialPart(item, materials)).join('，') + (materials.length ? '。' : '');
}

export function composePhotoMaterials(roleKit: readonly string[], photoFabricId: string | undefined, stock: AccessoryOption[], variant?: string) {
  const fabric = stock.find(item => item.id === photoFabricId && item.category === 'fabric_outfit');
  const preferred = roleKit.map((id, index) => index === 1 && fabric ? fabric.id : id);
  const suggestedMaterialIds = recommendedMaterialIds(preferred, stock);
  const materialPlan = suggestedMaterialIds.map(id => stock.find(item => item.id === id)!);
  const fabricNote = fabric && variant && suggestedMaterialIds.includes(fabric.id) ? fabric.label + '选' + variant + '。' : '';
  return { suggestedMaterialIds, materialPlan, dollDesign: describeDollMaterials(materialPlan) + fabricNote };
}
