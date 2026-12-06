export interface PersonaHairColor {
  mbti: string;
  code: string;
  colorName: string;
  trait: string;
  hex: string;
  promptColor: string;
  swatchImageUrl: string;
}

export const PERSONA_HAIR_COLORS: readonly PersonaHairColor[] = [
  {
    mbti: 'INTJ',
    code: '01',
    colorName: '炭黑',
    trait: '策略规划',
    hex: '#232528',
    promptColor: 'deep charcoal-black curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/intj.webp',
  },
  {
    mbti: 'INFJ',
    code: '02',
    colorName: '冰薄荷青',
    trait: '洞察共情',
    hex: '#B8D4D0',
    promptColor: 'icy pale mint-celadon curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/infj.webp',
  },
  {
    mbti: 'ESTJ',
    code: '03',
    colorName: '杏仁米',
    trait: '组织执行',
    hex: '#D7C4A3',
    promptColor: 'warm almond-beige curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/estj.webp',
  },
  {
    mbti: 'ISTJ',
    code: '04',
    colorName: '岩灰',
    trait: '细致守序',
    hex: '#8F8D8A',
    promptColor: 'soft stone-gray curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/istj.webp',
  },
  {
    mbti: 'ISFJ',
    code: '05',
    colorName: '象牙白',
    trait: '默默守护',
    hex: '#EAE5D5',
    promptColor: 'warm ivory-white curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/isfj.webp',
  },
  {
    mbti: 'ENFJ',
    code: '06',
    colorName: '奶油黄',
    trait: '温暖鼓舞',
    hex: '#E6D9A8',
    promptColor: 'soft butter-cream yellow curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/enfj.webp',
  },
  {
    mbti: 'ESFP',
    code: '07',
    colorName: '蜜橘橙',
    trait: '即兴表达',
    hex: '#D89A56',
    promptColor: 'warm honey-tangerine orange curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/esfp.webp',
  },
  {
    mbti: 'ISFP',
    code: '08',
    colorName: '灰藕粉',
    trait: '感受与审美',
    hex: '#CBC2C6',
    promptColor: 'muted dusty lotus pink-gray curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/isfp.webp',
  },
  {
    mbti: 'ESFJ',
    code: '09',
    colorName: '浅樱粉',
    trait: '亲切周到',
    hex: '#E7D4D3',
    promptColor: 'soft pale sakura blush-pink curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/esfj.webp',
  },
  {
    mbti: 'INTP',
    code: '10',
    colorName: '云朵白',
    trait: '好奇推演',
    hex: '#F3F4F6',
    promptColor: 'fluffy snow-cloud white curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/intp.webp',
  },
  {
    mbti: 'INFP',
    code: '11',
    colorName: '丁香紫',
    trait: '想象与理想',
    hex: '#D3BEDB',
    promptColor: 'soft lilac-lavender curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/infp.webp',
  },
  {
    mbti: 'ENFP',
    code: '12',
    colorName: '向日葵黄',
    trait: '热情探索',
    hex: '#E8CD63',
    promptColor: 'bright warm sunflower-yellow curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/enfp.webp',
  },
  {
    mbti: 'ESTP',
    code: '13',
    colorName: '焦糖棕',
    trait: '动手应变',
    hex: '#9F6634',
    promptColor: 'rich caramel-brown curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/estp.webp',
  },
  {
    mbti: 'ENTP',
    code: '14',
    colorName: '青柠绿',
    trait: '联想与创意',
    hex: '#C7CF6F',
    promptColor: 'fresh lime-chartreuse green curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/entp.webp',
  },
  {
    mbti: 'ENTJ',
    code: '15',
    colorName: '山莓红',
    trait: '果断带领',
    hex: '#AE282A',
    promptColor: 'vivid raspberry-red curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/entj.webp',
  },
  {
    mbti: 'ISTP',
    code: '16',
    colorName: '浅天蓝',
    trait: '冷静拆解',
    hex: '#9CB1C6',
    promptColor: 'soft pale sky-blue curly yarn hair',
    swatchImageUrl: '/assets/hair-colors/istp.webp',
  },
];

const HAIR_COLOR_BY_MBTI = new Map(PERSONA_HAIR_COLORS.map((item) => [item.mbti, item]));

export function getPersonaHairColor(mbti: string): PersonaHairColor {
  return HAIR_COLOR_BY_MBTI.get(mbti.trim().toUpperCase()) ?? PERSONA_HAIR_COLORS[0];
}
