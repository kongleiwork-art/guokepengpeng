import type { MaterialCategory, MaterialRecord } from '../../src/lib/types.ts';

type MaterialArtwork = [id: string, label: string, material: string, visualHint: string];

const artwork: [category: MaterialCategory, items: MaterialArtwork[]][] = [
  ['fabric_outfit', [
    ['cloud_cotton', '云朵棉面料', '云朵棉', '奶油色软布，垂坠处有宽圆褶皱'],
    ['organza_mesh', '欧根纱镭射网纱', '欧根纱网布', '黄绿色半透纱，表面有纵向亮纹'],
    ['satin_gradient', '琉璃丝缎渐变面料', '丝缎', '粉、蓝、紫与米白缎面，带柔和光泽'],
    ['fabric_scraps', '碎布头边角料', '拼布边角料', '细碎印花和锯齿裁边的彩色布片'],
    ['green_gauze', '绿色古风纱布', '纱布', '浅苔绿纱布，适合衣摆、围巾和披肩'],
    ['fabric_pieces', '论斤大布头', '混色布料', '藏蓝、深灰、米白、酒红及印花布块'],
  ]],
  ['nut_body', [
    ['egg_shell', '凤凰蛋（花口）', '花口蛋壳', '光滑奶白椭圆壳，边缘呈花瓣状开口'],
    ['half_bowl', '半碗木橘壳（进口）', '木橘果壳', '浅黄圆壳，内侧深棕且有颗粒纹路'],
    ['doll_blank', '印尼黑果（娃娃头身体料）', '果壳半成品', '编织纹壳盖和棕黄圆果实，适合作小娃娃头身'],
    ['water_bell', '水铃桐（salin）', '水铃桐果壳', '棕褐纵纹，果口有自然起伏'],
    ['panji', '印尼黑果（panji）', '黑果果壳', '浅棕外壳带细褶，深棕内壁'],
    ['plant_bowl', '半碗木橘壳（国产）', '木橘果壳', '浅米色圆碗形，边缘顺滑'],
    ['pear_shell', '洋梨果壳', '洋梨果壳', '米棕底色带天然浅斑点，梨形饱满外壳或剖面壳'],
    ['large_pod', '豆荚（单豆）', '豆荚果壳', '棕黄厚实豆荚壳，轮廓长圆可作娃娃主体'],
  ]],
  ['fruit_body', [
    ['pala', '花豆蔻（pala圆口）', '花豆蔻', '红棕光泽椭圆壳，圆口切面呈碗状'],
    ['five_eye_fruit', '五眼果', '五眼果', '浅米色椭圆果核，带数个深色孔眼'],
    ['rangoon_creeper', '使君子（五棱子）', '使君子果', '深棕尖头果实，长轴有清晰棱线'],
    ['eucalyptus', '尤加利果（僵尸果）', '尤加利果', '嫩绿短筒状果杯，杯口可见棕色三瓣'],
    ['cross_fruit', '十字果', '十字果', '灰棕果皮裂成数瓣，适合装饰或鼻尖'],
    ['citrus', '柠檬片·小青柠', '青柠果干', '深绿果皮围住橙黄放射状果瓣'],
    ['capped_acorn', '橡果（光帽）', '橡果', '暖棕光滑果身搭配纹理光帽壳斗'],
    ['peace_bean', '平安豆', '平安豆', '红褐色光滑扁圆豆体，适合作为娃娃主体'],
    ['football_acorn', '橡果（鳞帽）', '橡子', '深棕椭圆果实配立体鱼鳞纹理果帽'],
    ['ring_cup', '橡果帽', '橡果帽', '棕色杯状果帽，外侧有一圈圈凸纹'],
    ['soap_pod', '皂荚果', '猪牙皂果荚', '深棕细长弧形荚，像向上弯起的小舟'],
    ['soap_bean', '皂角籽', '皂角籽', '椭圆豆体呈棕色或浅琥珀色'],
    ['mini_pumpkin', '小南瓜', '迷你南瓜', '黄橙色多瓣纹理，轮廓圆而扁'],
    ['mini_acorn', '小山捻', '小山捻', '淡金色有纵纹的小果，适作手脚小件'],
    ['camphor_slice', '香樟木片', '香樟木', '中心浅米色可见规整年轮，边沿保留树皮'],
    ['wood_vine_slice', '木藤片', '木藤木片', '带粗糙树皮和不规则放射状纹理的椭圆切片'],
    ['red_sword_bean', '红刀豆', '红刀豆', '暗红紫光泽扁椭圆大刀豆，适合做手脚或抱饰'],
  ]],
  ['yarn_hair', [
    ['mixed_yarn', '手混线盲盒', '手混毛线', '粉、蓝、浅绿混色纤维绕成松散团状'],
    ['teddy_wig', '泰迪卷假发（14色）', '泰迪卷假发', '小团贴头卷发，多种自然色和柔和彩色'],
    ['teddy_wool', '泰迪卷羊毛圈圈', '圈圈羊毛', '黄、蓝、灰、绿等绒密小卷，能表现短卷发'],
    ['mohair_silk', '苏利马海毛真丝细线', '马海毛真丝线', '线团细软蓬松，有红、蓝、紫和灰棕色'],
  ]],
  ['marine_charm', [
    ['seashell_mix', '小贝壳海螺混装', '贝壳与海螺', '米白螺旋海螺、有肋纹扇贝与橙色星状件'],
    ['sea_decor', '海星贝壳装饰', '海洋造型饰件', '浅蓝、粉紫等虹彩贝壳和海星小饰件'],
    ['starfish_bead', '海星造型珠', '海星造型珠', '奶油黄和蜜棕色的小五角星形珠'],
    ['micro_shells', '超小海螺海星400颗', '微型海洋饰件', '白色、粉色和卡其色的微型螺旋壳'],
  ]],
  ['hardware_charm', [
    ['leaf_vine', '仿真叶藤条', '布艺仿真藤', '明绿短叶沿软藤分布，适合缠绕或当围饰'],
    ['moss_mat', '仿真苔藓草皮', '仿真苔藓', '鲜绿绒状苔面，可作小片底座点缀'],
    ['animal_buttons', '动物木头纽扣（木头纽扣/动物木片）', '木扣/木片', '动物造型木片、星星与圆形木扣，带木纹与扣孔'],
    ['resin_glasses', '树脂眼镜配件', '树脂', '棕米色圆框与方框的迷你眼镜'],
    ['check_bows', '布艺格子小蝴蝶结', '格纹布', '暖红、米白、棕色格纹的小蝴蝶结'],
    ['resin_eyes', '树脂斗鸡眼', '树脂眼睛', '白底黑瞳的双眼，含眯眼等表情组合'],
    ['color_check_bows', '格纹蝴蝶结', '彩色格纹布', '黄、蓝、粉与淡紫的细格纹蝴蝶结'],
    ['coconut_buttons', '椰壳纽扣', '椰壳纽扣', '棕色天然花纹，含圆形和花形等复古扣'],
    ['toy_eyes_nose', '玩偶黑眼鼻', '玩偶五官配件', '亮黑圆眼、椭圆鼻和三角鼻，用于娃娃五官'],
    ['matte_bows', '磨砂蝴蝶结', '磨砂饰件', '粉、白、浅灰蓝与黑色的低光泽蝴蝶结'],
    ['warm_bows', '美拉德粉棕蝴蝶结', '布带', '粉棕、米白和砖红的布带蝴蝶结'],
    ['mini_bows', '迷你蝴蝶结多色', '彩色细织带', '红、紫、绿、黄等细窄织带蝴蝶结'],
    ['screw_eyes', '羊角钉', '金属', '带螺纹的圆头小挂圈'],
    ['waxed_cord', '韩国蜡线', '蜡线', '黑色、棕色和酒红色的光洁细蜡线'],
    ['suede_cord', '鹿皮绒麂皮绳', '麂皮绒绳', '多色细绳卷，表面有柔软绒感'],
    ['hemp_twine', '麻绳', '麻纤维绳', '暖卡其色麻绳，表面可见平行纤维纹理'],
    ['tie_dye_wood_slice', '扎染木片', '木质花片', '激光镂刻的花朵与树叶形木片，可点缀帽檐或裙摆'],
  ]],
];

export const RETIRED_MATERIAL_IDS = ['kit_walnut', 'kit_double_pod', 'kit_moss_sprite'] as const;

export const MATERIAL_PACK = artwork.flatMap(([category, items]) =>
  items.map(([fileName, label, material, visualHint]) => ({
    id: 'kit_' + fileName,
    label,
    material,
    category,
    visualHint,
    referenceImageUrl: '/assets/materials/' + fileName + '.webp',
  }))
).map((item, index): MaterialRecord => ({
  ...item,
  sortOrder: index - 100,
  inStock: true,
}));

export const MATERIAL_PACK_BY_ID = new Map(MATERIAL_PACK.map((item) => [item.id, item]));

// Crop coordinates refer to the 480 px fabric_pieces illustration from the workshop pack.
export const PALETTE_FABRICS: Record<string, {
  id: string; variant: string; crop?: { left: number; top: number; width: number; height: number };
}> = {
  green: { id: 'kit_green_gauze', variant: '浅苔绿' },
  cream: { id: 'kit_cloud_cotton', variant: '奶油色' },
  dark: { id: 'kit_fabric_pieces', variant: '深灰色', crop: { left: 236, top: 138, width: 200, height: 122 } },
  blue: { id: 'kit_fabric_pieces', variant: '藏蓝色', crop: { left: 36, top: 18, width: 202, height: 116 } },
  warm: { id: 'kit_fabric_pieces', variant: '酒红色', crop: { left: 241, top: 16, width: 193, height: 119 } },
  ivory: { id: 'kit_fabric_pieces', variant: '米白色', crop: { left: 36, top: 133, width: 198, height: 115 } },
  floral: { id: 'kit_fabric_pieces', variant: '蓝黄印花', crop: { left: 38, top: 248, width: 192, height: 118 } },
  pastel: { id: 'kit_satin_gradient', variant: '柔和渐变色' },
  patterned: { id: 'kit_fabric_scraps', variant: '细碎印花' },
  organza: { id: 'kit_organza_mesh', variant: '黄绿半透纱' },
};

const CONSTRUCTION_HINTS: Record<string, string> = {
  kit_large_pod: '这是机械臂抓取的硬质身体大壳。只取参考图中一整颗单豆荚果壳作为娃娃可见的实体躯干（身体主体），保留天然厚实哑光豆荚纹理与轮廓；布料只能系在腰间、肩颈或作局部围巾/短裙围边，必须清楚露出大片豆荚果壳身体。',
  kit_water_bell: '这是机械臂抓取的硬质身体大壳。取参考图中一颗水铃桐果壳作为娃娃可见的实体躯干（身体主体），保留棕褐纵纹与波浪果口；布料仅作围巾或局部裙围，不可遮盖整个果壳身体。',
  kit_panji: '这是机械臂抓取的硬质身体大壳。取参考图中一颗印尼黑果（panji）作为娃娃可见的实体躯干（身体主体），保留浅棕细褶外壳；布料仅作局部领巾或腰围，露出清晰果壳身躯。',
  kit_doll_blank: '这是机械臂抓取的硬质身体大壳。只取参考图中一套果壳头身料（或主果壳）作为娃娃可见的实体躯干，保留天然编织纹壳与光滑棕黄圆果质感；布料仅作局部披肩或腰围。',
  kit_half_bowl: '这是工坊主推的 5–6cm A05 进口半碗木橘大壳。严格对齐 16 型图鉴娃娃造型：用木橘半碗大壳作圆润壳帽与宽钟形大壳底座结构，外部温润搭配所选布料衣裙、围巾与缝线蕾丝花边，呈饱满敦实的小娃娃身形（绝不画成光秃瘦长的椭圆形杏仁/豆子躯干）。',
  kit_plant_bowl: '这是工坊主推的 5–6cm A06 国产半碗木橘大壳。严格对齐 16 型图鉴娃娃造型：用木橘半碗大壳作圆润壳帽与宽钟形大壳底座结构，外部温润搭配所选布料衣裙、围巾与缝线蕾丝花边，呈饱满敦实的小娃娃身形（绝不画成光秃瘦长的椭圆形杏仁/豆子躯干）。',
  kit_egg_shell: '这是机械臂抓取的硬质身体大壳。只取参考图中一颗花口奶白凤凰蛋壳作为娃娃可见的实体躯干（身体主体），保留花瓣状开口与光滑奶白质感；布料仅作局部围裙或蝴蝶结腰带。',
  kit_peace_bean: '这是机械臂抓取的硬质身体大壳。以一颗红褐色光滑扁圆平安豆作为娃娃可见的实体躯干（身体主体），保留光滑植物硬壳反光；布料仅作围巾或局部衣边。',
  kit_pear_shell: '这是机械臂抓取的硬质身体大壳。只取一颗带细碎自然斑点的洋梨果壳作为娃娃可见的实体躯干（身体主体），保留哑光干燥植物壳肌理；布料仅作围巾或局部衣边，不可包住整颗果壳。',
  kit_capped_acorn: '直接使用一颗天然干橡果作为娃娃核心身躯，保留尖端、果梗和光帽壳斗的天然质地，所有纤维只出现在清单列出的绳段和布料上。',
  kit_fabric_pieces: '取图册中一整块布样，素色布与印花布是不同的选择。整片沿用同一布样，保留可见裁边，作为一层围布。',
  kit_hemp_twine: '两段独立麻绳各自固定在娃娃一侧，左右各露出一个自由剪口，可以从正面分别数出两段。',
  kit_red_sword_bean: '选取光泽暗红紫色的扁椭圆红刀豆作手脚或胸前配饰。',
  kit_wood_vine_slice: '选用带自然树皮边与木质放射纹理的小木藤切片作帽饰或底座点缀。',
  kit_tie_dye_wood_slice: '选取花朵或树叶形浅木片作帽冠、围领或裙摆装饰。',
  kit_mini_pumpkin: '点缀一颗黄橙色迷你小南瓜作帽侧、抱饰或脚边伴手礼，保持娃娃本体比例协调。',
  kit_resin_glasses: '为娃娃架上一副棕色或米色迷你树脂眼镜，贴合双眼位置。',
  kit_sea_decor: '取虹彩小贝壳或海星饰件缀于帽檐、领口或裙摆一角。',
  kit_seashell_mix: '取一枚米白小海螺或扇贝点缀帽饰或胸口系带。',
  kit_starfish_bead: '取一枚奶油黄或蜜棕小海星珠点缀发间或衣襟。',
  kit_micro_shells: '取微型螺旋小贝壳点缀在花边或帽缘细节处。',
  kit_eucalyptus: '以嫩绿尤加利小果杯点缀帽檐或领口，保留干燥三瓣果口质感。',
  kit_citrus: '取一片橙黄青柠果干片缀于发侧或胸前作明亮森系点缀。',
  kit_ring_cup: '选用棕色带凸纹的天然橡果帽扣作娃娃迷你小帽顶或挂饰点缀。',
  kit_camphor_slice: '选用带年轮与树皮边的小香樟木片作底座垫片或帽子徽章。',
  kit_five_eye_fruit: '取浅米色五眼果作手脚小果坠或胸前天然挂饰，保留孔眼纹理。',
  kit_animal_buttons: '取一枚动物或星星造型浅木扣点缀在衣襟、背包或领结正中。',
  kit_leaf_vine: '将明绿仿真小叶藤条轻绕在领口、帽檐或手腕边作缠枝点缀。',
  kit_teddy_wool: '仅使用图中的蓬松羊毛卷线束作为娃娃卷发；严格忽略参考图中多余的泰迪熊玩偶、成品娃娃头或其他杂物。',
  kit_teddy_wig: '仅使用图中的蓬松卷曲假发毛线色团；严格忽略参考图中多余的成品娃娃头、眼镜、蝴蝶结、纽扣或胶水等杂物。',
  kit_satin_gradient: '仅使用柔和丝缎渐变布料裁成裙摆或披肩；严格忽略参考图中的现成连衣裙轮廓。',
  kit_green_gauze: '仅使用浅苔绿纱布料裹作衣裙或围巾；严格忽略参考图中的成品小熊/兔子玩偶或挂饰。',
  kit_moss_mat: '仅提取鲜绿苔藓草皮纹理作小块点缀；严格忽略参考图中的苔藓小屋或藤蔓背景。',
  kit_toy_eyes_nose: '仅使用亮黑圆眼珠与黑色/深色小鼻子五官件；严格忽略参考图中多余的蘑菇或彩色圆片杂物。',
};

export function selectedFabricSwatch(id: string, dollDesign?: string) {
  const label = MATERIAL_PACK_BY_ID.get(id)?.label;
  return Object.values(PALETTE_FABRICS).find(item =>
    item.id === id && label && dollDesign?.includes(label + '选' + item.variant + '。'));
}

export function materialConstructionHint(id: string, dollDesign?: string) {
  const swatch = selectedFabricSwatch(id, dollDesign);
  const isSolidPiece = id === 'kit_fabric_pieces' && swatch?.variant !== '蓝黄印花';
  const color = swatch ? '采用图册中的' + (isSolidPiece ? '纯色' : '') + swatch.variant + '布样。' : '';
  return (CONSTRUCTION_HINTS[id] ?? '') + color;
}
