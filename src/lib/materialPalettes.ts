import { describeDollMaterials } from './materialCategories';
import type { AccessoryOption } from './types';

export const MAX_CUSTOM_MATERIALS = 8;

export interface FabricSwatchOption {
  key: string;
  label: string;
  materialId: string;
  variant: string;
  preview: string;
  note: string;
}

export const FABRIC_SWATCH_OPTIONS: FabricSwatchOption[] = [
  { key: 'cream', label: '奶油云朵棉', materialId: 'kit_cloud_cotton', variant: '奶油色', preview: '#F6EFE0', note: '柔和奶油纯棉' },
  { key: 'green', label: '浅苔绿纱布', materialId: 'kit_green_gauze', variant: '浅苔绿', preview: '#9FB89E', note: '轻盈苔绿薄纱' },
  { key: 'blue', label: '藏蓝素布', materialId: 'kit_fabric_pieces', variant: '藏蓝色', preview: '#2E4161', note: '沉稳深蓝纯布' },
  { key: 'dark', label: '深灰素布', materialId: 'kit_fabric_pieces', variant: '深灰色', preview: '#464C54', note: '炭灰质感布料' },
  { key: 'warm', label: '酒红素布', materialId: 'kit_fabric_pieces', variant: '酒红色', preview: '#7E3E52', note: '温暖浆果红布' },
  { key: 'ivory', label: '米白素布', materialId: 'kit_fabric_pieces', variant: '米白色', preview: '#ECE3CF', note: '浅米厚实素布' },
  {
    key: 'floral',
    label: '蓝黄印花布',
    materialId: 'kit_fabric_pieces',
    variant: '蓝黄印花',
    preview: 'linear-gradient(135deg,#5D7FA3 0%,#E8C96B 55%,#E67B8E 100%)',
    note: '手帐印花布块',
  },
  {
    key: 'patterned',
    label: '细碎印花拼布',
    materialId: 'kit_fabric_scraps',
    variant: '细碎印花',
    preview: 'linear-gradient(135deg,#D98C7A 0%,#F2D492 50%,#7DA898 100%)',
    note: '田园细碎拼布',
  },
  {
    key: 'pastel',
    label: '琉璃渐变丝缎',
    materialId: 'kit_satin_gradient',
    variant: '柔和渐变色',
    preview: 'linear-gradient(135deg,#E7B7CF 0%,#B4CAE6 50%,#CFC0E8 100%)',
    note: '柔润渐变缎面',
  },
  {
    key: 'organza',
    label: '青柠镭射网纱',
    materialId: 'kit_organza_mesh',
    variant: '黄绿半透纱',
    preview: 'linear-gradient(135deg,#C8DE9A 0%,#E9F0B8 55%,#9EC9A0 100%)',
    note: '通透细闪网纱',
  },
];

export interface CraftPalettePreset {
  key: string;
  name: string;
  colors: [string, string];
  swatchKey: string;
  materialIds: string[];
}

export const CRAFT_PALETTE_PRESETS: CraftPalettePreset[] = [
  {
    key: 'forest',
    name: '森系苔绿',
    colors: ['#5E8068', '#A67C52'],
    swatchKey: 'green',
    materialIds: ['kit_capped_acorn', 'kit_green_gauze', 'kit_teddy_wool', 'kit_hemp_twine', 'kit_coconut_buttons', 'kit_toy_eyes_nose'],
  },
  {
    key: 'cream',
    name: '奶油甜暖',
    colors: ['#E9D8BE', '#C9896B'],
    swatchKey: 'cream',
    materialIds: ['kit_pear_shell', 'kit_cloud_cotton', 'kit_teddy_wig', 'kit_warm_bows', 'kit_toy_eyes_nose'],
  },
  {
    key: 'denim',
    name: '复古丹宁',
    colors: ['#2E4161', '#9B7B58'],
    swatchKey: 'blue',
    materialIds: ['kit_panji', 'kit_fabric_pieces', 'kit_mohair_silk', 'kit_resin_glasses', 'kit_coconut_buttons', 'kit_toy_eyes_nose'],
  },
  {
    key: 'burgundy',
    name: '酒红学院',
    colors: ['#7E3E52', '#473B35'],
    swatchKey: 'warm',
    materialIds: ['kit_water_bell', 'kit_fabric_pieces', 'kit_teddy_wool', 'kit_check_bows', 'kit_waxed_cord', 'kit_toy_eyes_nose'],
  },
  {
    key: 'ocean',
    name: '海风贝壳',
    colors: ['#8CB5CF', '#E8D5E2'],
    swatchKey: 'pastel',
    materialIds: ['kit_egg_shell', 'kit_satin_gradient', 'kit_mixed_yarn', 'kit_seashell_mix', 'kit_starfish_bead', 'kit_toy_eyes_nose'],
  },
  {
    key: 'floral',
    name: '碎花田园',
    colors: ['#D88E72', '#E8C56E'],
    swatchKey: 'patterned',
    materialIds: ['kit_mini_pumpkin', 'kit_fabric_scraps', 'kit_teddy_wig', 'kit_citrus', 'kit_color_check_bows', 'kit_toy_eyes_nose'],
  },
];

export function buildCustomDollDesign(
  materials: AccessoryOption[],
  fabricChoice?: { id: string; variant: string } | null,
): string {
  const base = describeDollMaterials(materials);
  if (!fabricChoice) return base;
  const matched = materials.find((item) => item.id === fabricChoice.id);
  if (!matched) return base;
  return `${base}${matched.label}选${fabricChoice.variant}。`;
}
