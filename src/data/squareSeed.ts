export type SquareCategory = 'all' | 'diary' | 'match' | 'topic';

export interface SquareTopic {
  id: string;
  tag: string;
  title: string;
  subtitle: string;
}

export interface SquareComment {
  id: string;
  author: string;
  mbti?: string;
  content: string;
  createdAt: string;
}

export interface SquarePost {
  id: string;
  category: Exclude<SquareCategory, 'all'>;
  author: string;
  dollName: string;
  mbti: string;
  personaName: string;
  imageUrl: string;
  topicTag: string;
  content: string;
  materialTags: string[];
  bumps: number;
  bumpedByMe?: boolean;
  comments: SquareComment[];
  createdAt: string;
  demoDollId?: string;
  isUserCreated?: boolean;
}

export interface SquareMatchTarget {
  id: string;
  mbti: string;
  dollName: string;
  personaName: string;
  label: string;
  score: number;
  greeting: string;
  imageUrl: string;
  demoDollId?: string;
}

export interface SquareState {
  posts: SquarePost[];
  bumpedMatchIds: string[];
}

export const SQUARE_STORAGE_KEY = 'nutshell_square_state_v1';
export const SQUARE_NICKNAME_KEY = 'nutshell_square_nickname_v1';

export const SQUARE_TOPICS: SquareTopic[] = [
  {
    id: 'acorn',
    tag: '#秋日橡果手作',
    title: '秋日橡果手作',
    subtitle: '分享带帽橡果与森林苔绿搭配',
  },
  {
    id: 'mbti',
    tag: '#MBTI人格穿搭',
    title: 'MBTI 人格穿搭',
    subtitle: '晒出最贴合你性格的果壳娃娃',
  },
  {
    id: 'craft',
    tag: '#材料巧思改造',
    title: '材料巧思改造',
    subtitle: '核桃壳、柠檬片与纽扣的创意玩法',
  },
  {
    id: 'mood',
    tag: '#今日手帐心情',
    title: '今日手帐心情',
    subtitle: '带果壳娃桌面陪伴或出门打卡',
  },
];

export const ZAKKA_PERSONA_SUMMARIES: Array<{
  mbti: string;
  personaName: string;
  defaultDollName: string;
  demoDollId?: string;
}> = [
  { mbti: 'ENFP', personaName: '探险家', defaultDollName: '薄荷橡果', demoDollId: 'demo-acorn' },
  { mbti: 'INTJ', personaName: '规划者', defaultDollName: '紫雾栗子', demoDollId: 'demo-chestnut' },
  { mbti: 'INFP', personaName: '梦想家', defaultDollName: '蜜桃胡桃', demoDollId: 'demo-walnut' },
  { mbti: 'ESTP', personaName: '行动派', defaultDollName: '焦糖榛子', demoDollId: 'demo-hazelnut' },
  { mbti: 'INTP', personaName: '思考者', defaultDollName: '雾银松籽' },
  { mbti: 'ENTJ', personaName: '组织者', defaultDollName: '酒红水铃' },
  { mbti: 'ENTP', personaName: '点子王', defaultDollName: '丁香跃豆' },
  { mbti: 'INFJ', personaName: '倾听者', defaultDollName: '苔绿月豆' },
  { mbti: 'ENFJ', personaName: '鼓励者', defaultDollName: '蜂蜜豆蔻' },
  { mbti: 'ISTJ', personaName: '守序者', defaultDollName: '格纹豆荚' },
  { mbti: 'ISFJ', personaName: '照顾者', defaultDollName: '奶油雏菊' },
  { mbti: 'ESTJ', personaName: '执行者', defaultDollName: '咖格橡果' },
  { mbti: 'ESFJ', personaName: '联络者', defaultDollName: '碎花五眼果' },
  { mbti: 'ISTP', personaName: '手作家', defaultDollName: '丹宁香樟' },
  { mbti: 'ISFP', personaName: '观察者', defaultDollName: '青苔小果' },
  { mbti: 'ESFP', personaName: '玩伴', defaultDollName: '紫绒海螺' },
];

const PERSONA_SUMMARY_BY_MBTI = new Map(
  ZAKKA_PERSONA_SUMMARIES.map((p) => [p.mbti, p])
);

export const INITIAL_SQUARE_POSTS: SquarePost[] = [
  {
    id: 'sq_post_enfp',
    category: 'diary',
    author: '小林 · 展位主理',
    dollName: '薄荷橡果',
    mbti: 'ENFP',
    personaName: '探险家',
    imageUrl: '/assets/personas/zakka_enfp.jpg',
    topicTag: '#秋日橡果手作',
    content: '给 ENFP 小探险家缝好蓝绿格纹尖顶帽了！帽檐挂了一颗真带帽橡果，出门散步时黄铜小铃铛脚步会轻轻叮当响。',
    materialTags: ['带帽橡果', '云朵棉面料', '格纹蝴蝶结'],
    bumps: 28,
    comments: [
      {
        id: 'sq_c_1',
        author: '阿木',
        mbti: 'INFJ',
        content: '蓝绿格子配铃铛脚好灵动，一眼就感觉很 ENFP！',
        createdAt: '2小时前',
      },
      {
        id: 'sq_c_2',
        author: '柚子茶',
        mbti: 'INFP',
        content: '帽尖挂橡果这个细节我也要学着缝一个！',
        createdAt: '45分钟前',
      },
    ],
    createdAt: '今天 10:15',
    demoDollId: 'demo-acorn',
  },
  {
    id: 'sq_post_intj',
    category: 'match',
    author: '沉静草图本',
    dollName: '紫雾栗子',
    mbti: 'INTJ',
    personaName: '规划者',
    imageUrl: '/assets/personas/zakka_intj.jpg',
    topicTag: '#MBTI人格穿搭',
    content: '用藏青和紫灰拼布缝了尖顶小帽，还缠了琥珀晶尖树枝小杖。有一起琢磨奇思妙想的 ENFP / ENTP 搭子来碰一碰吗？',
    materialTags: ['印尼黑果Panji', '大块布头', '椰壳纽扣'],
    bumps: 24,
    comments: [
      {
        id: 'sq_c_3',
        author: '早春气泡水',
        mbti: 'ENFP',
        content: 'ENFP 前来报道！黄铜圆眼镜配上小法杖太有法师范儿了。',
        createdAt: '1小时前',
      },
    ],
    createdAt: '今天 09:40',
    demoDollId: 'demo-chestnut',
  },
  {
    id: 'sq_post_infp',
    category: 'topic',
    author: '晚风棉花糖',
    dollName: '蜜桃胡桃',
    mbti: 'INFP',
    personaName: '梦想家',
    imageUrl: '/assets/personas/zakka_infp.jpg',
    topicTag: '#材料巧思改造',
    content: '把干柠檬片和迷你核桃壳一起系在奶白亚麻裙摆边，再点上两朵淡黄干花，瞬间有了温软的手帐午后气息。',
    materialTags: ['核桃壳', '小青柠柠檬片', '云朵棉面料'],
    bumps: 31,
    comments: [
      {
        id: 'sq_c_4',
        author: '小苔藓',
        mbti: 'ISFP',
        content: '柠檬片和亚麻色配在一起好干净，像水彩明信片。',
        createdAt: '3小时前',
      },
    ],
    createdAt: '昨天 21:10',
    demoDollId: 'demo-walnut',
  },
  {
    id: 'sq_post_estp',
    category: 'diary',
    author: '风车少年',
    dollName: '焦糖榛子',
    mbti: 'ESTP',
    personaName: '行动派',
    imageUrl: '/assets/personas/zakka_estp.jpg',
    topicTag: '#今日手帐心情',
    content: '带焦糖榛子去咖啡店坐窗边，草编小渔夫帽配上松鼠木头扣，店员以为是我去市集淘到的孤品挂件！',
    materialTags: ['橡子足球果', '动物木头纽扣', '鹿皮绒麂皮绳'],
    bumps: 19,
    comments: [
      {
        id: 'sq_c_5',
        author: '糖炒板栗',
        mbti: 'ISTP',
        content: '这个草编帽配十字果木扣很有户外行动派的味道！',
        createdAt: '昨天 19:05',
      },
    ],
    createdAt: '昨天 17:30',
    demoDollId: 'demo-hazelnut',
  },
  {
    id: 'sq_post_infj',
    category: 'match',
    author: '山间月光',
    dollName: '苔绿月豆',
    mbti: 'INFJ',
    personaName: '倾听者',
    imageUrl: '/assets/personas/zakka_infj.jpg',
    topicTag: '#MBTI人格穿搭',
    content: '倒扣的天然半碗壳小帽像一把安静的林间小伞，浅苔绿轻纱配月亮干豆挂饰，很适合安静书桌角落。求温柔同频碰友~',
    materialTags: ['天然植物半碗壳', '绿色古风纱布', '麻绳'],
    bumps: 22,
    comments: [
      {
        id: 'sq_c_6',
        author: '向日葵麦片',
        mbti: 'ENFJ',
        content: 'ENFJ 来轻轻碰一下！月亮干豆挂饰细节好戳心。',
        createdAt: '昨天 16:20',
      },
    ],
    createdAt: '昨天 15:10',
  },
  {
    id: 'sq_post_intp',
    category: 'topic',
    author: '拆解小工坊',
    dollName: '雾银松籽',
    mbti: 'INTP',
    personaName: '思考者',
    imageUrl: '/assets/personas/zakka_intp.jpg',
    topicTag: '#材料巧思改造',
    content: '给灰度格纹贝雷帽别了个迷你半碗壳与小铜铃，胸口绑一小截肉桂条，做手工的时候真的能闻到淡淡木质香。',
    materialTags: ['进口干果半碗壳', '卡通树脂眼镜', '大块布头'],
    bumps: 17,
    comments: [],
    createdAt: '前天 20:45',
  },
  {
    id: 'sq_post_enfj',
    category: 'diary',
    author: '暖阳手帐社',
    dollName: '蜂蜜豆蔻',
    mbti: 'ENFJ',
    personaName: '鼓励者',
    imageUrl: '/assets/personas/zakka_enfj.jpg',
    topicTag: '#今日手帐心情',
    content: '双丸子头系上美拉德格纹蝴蝶结，再别一颗红棕 pAla 豆蔻小果！每次低头写日程看到它笑眯眯的样子都觉得很治愈。',
    materialTags: ['pala花豆蔻', '琉璃丝缎渐变', '美拉德蝴蝶结'],
    bumps: 26,
    comments: [
      {
        id: 'sq_c_7',
        author: '软云吐司',
        mbti: 'INFP',
        content: '粉橘渐变裙摆太温柔了！已偷偷收藏进灵感本。',
        createdAt: '前天 18:10',
      },
    ],
    createdAt: '前天 16:00',
  },
  {
    id: 'sq_post_istj',
    category: 'topic',
    author: '针脚研究所',
    dollName: '格纹豆荚',
    mbti: 'ISTJ',
    personaName: '守序者',
    imageUrl: '/assets/personas/zakka_istj.jpg',
    topicTag: '#MBTI人格穿搭',
    content: '强迫症极度舒适的一只！藏青卡其正中拼接、两颗椰壳四孔扣间距精确对齐，侧边别了一枚榼藤双节豆荚。',
    materialTags: ['榼藤豆荚单双', '大块布头', '椰壳纽扣复古混装'],
    bumps: 15,
    comments: [],
    createdAt: '3天前',
  },
  {
    id: 'sq_post_istp',
    category: 'topic',
    author: '木屑与线团',
    dollName: '丹宁香樟',
    mbti: 'ISTP',
    personaName: '手作家',
    imageUrl: '/assets/personas/zakka_istp.jpg',
    topicTag: '#材料巧思改造',
    content: '拿手边余料给小围裙侧边系了一片香樟木年轮片，头顶工匠帽用麻绳捆了一颗迷你松果，整只挂件粗犷又耐看。',
    materialTags: ['香樟木片', '榼藤大豆荚', '麻绳'],
    bumps: 21,
    comments: [],
    createdAt: '3天前',
  },
  {
    id: 'sq_post_esfp',
    category: 'match',
    author: '贝壳汽水',
    dollName: '紫绒海螺',
    mbti: 'ESFP',
    personaName: '玩伴',
    imageUrl: '/assets/personas/zakka_esfp.jpg',
    topicTag: '#秋日橡果手作',
    content: '紫色大卷毛双团子配白贝壳和橘色莲蓬柠檬片，下面挂满麻绳小流苏！找同样爱热闹的手帐同好碰一下～',
    materialTags: ['迷你小南瓜', '小贝壳海螺混装', '麂皮绳'],
    bumps: 25,
    comments: [
      {
        id: 'sq_c_8',
        author: '柠檬气泡',
        mbti: 'ENTP',
        content: '这只表情太有戏啦，碰一下直接快乐加倍！',
        createdAt: '2天前',
      },
    ],
    createdAt: '4天前',
  },
];

export const MBTI_MATCH_PAIRS: Record<
  string,
  Array<{ mbti: string; label: string; score: number; greeting: string }>
> = {
  ENFP: [
    { mbti: 'INTJ', label: '灵感互补', score: 97, greeting: '你的新点子我记在草图本里了，我们一步步把它做出来。' },
    { mbti: 'INFJ', label: '灵魂同频', score: 95, greeting: '慢慢说呀，你那些闪闪发光的小故事我都爱听。' },
    { mbti: 'ENTP', label: '奇思搭子', score: 92, greeting: '走，再去试一种从来没见过的果壳拼法！' },
  ],
  INTJ: [
    { mbti: 'ENFP', label: '灵感互补', score: 97, greeting: '嘿！我刚发现一颗带帽橡果，快来看怎么搭配！' },
    { mbti: 'ENTP', label: '思辨火花', score: 94, greeting: '给你出个手工结构难题，我们比赛看谁先拼完。' },
    { mbti: 'INFJ', label: '静谧共鸣', score: 91, greeting: '书桌这一角留给你，各自做手工也很安心。' },
  ],
  INFP: [
    { mbti: 'ENFJ', label: '温柔治愈', score: 96, greeting: '今天的色彩配得真好看，辛苦啦，坐下来歇一会儿吧。' },
    { mbti: 'ENTJ', label: '梦想落地', score: 93, greeting: '把你想做的故事拆成三步，我来帮你准备好材料。' },
    { mbti: 'INFJ', label: '灵魂笔友', score: 92, greeting: '今天的手帐风轻轻吹过，这枚月亮豆送给你留念。' },
  ],
  ESTP: [
    { mbti: 'ISFJ', label: '动静相宜', score: 95, greeting: '出门探索记得带好针线包，回来我帮你把线头收整齐。' },
    { mbti: 'ISTJ', label: '行动拍档', score: 92, greeting: '尺寸和扣位我都标好了，现在就可以动手开拼！' },
    { mbti: 'ESFP', label: '快乐搭子', score: 94, greeting: '铃铛和小贝壳都准备好啦，我们把桌面变成小市集！' },
  ],
  INTP: [
    { mbti: 'ENTJ', label: '结构默契', score: 95, greeting: '你负责拆解原理，我负责定好分工，下午就能出成品。' },
    { mbti: 'ESTJ', label: '严谨协作', score: 91, greeting: '每颗纽扣和麻绳长度我都归类摆好了，方便你随时取用。' },
    { mbti: 'ENTP', label: '脑洞共振', score: 93, greeting: '这颗果壳反过来戴好像还能改成一顶小斗笠！' },
  ],
  ENTJ: [
    { mbti: 'INFP', label: '浪漫平衡', score: 93, greeting: '谢谢你总能把我的小幻想当真，今天也想听你的好主意。' },
    { mbti: 'INTP', label: '推演拍档', score: 95, greeting: '我刚把五金扣的连接结构推算清楚，这套方案很稳。' },
    { mbti: 'ISTP', label: '高效工坊', score: 92, greeting: '图纸看过一遍了，打孔和绑绳交给我来干脆搞定。' },
  ],
  ENTP: [
    { mbti: 'INFJ', label: '心灵共振', score: 95, greeting: '不管你有多少天马行空的想法，我都愿意耐心陪你聊完。' },
    { mbti: 'INTJ', label: '棋逢对手', score: 94, greeting: '这个拼接顺序有点意思，不过我有个更精简的画法。' },
    { mbti: 'ENFP', label: '点子爆炸', score: 92, greeting: '干脆把柠檬片和碎花布头全混在一起试试看！' },
  ],
  INFJ: [
    { mbti: 'ENFP', label: '点亮微光', score: 95, greeting: '带了阳光和新鲜事回来！快看这颗小橡果像不像在笑？' },
    { mbti: 'ENTP', label: '启发伙伴', score: 95, greeting: '给你看个新点子，说不定刚好合你心意～' },
    { mbti: 'INFP', label: '同频守望', score: 92, greeting: '安静待在一起挑布料颜色，时间一下子就软下来了。' },
  ],
  ENFJ: [
    { mbti: 'INFP', label: '温柔互宠', score: 96, greeting: '挑了一块软绵绵的云朵棉，特意留给你做小围巾呀。' },
    { mbti: 'ISFP', label: '审美共振', score: 93, greeting: '刚才阳光照在浅苔绿纱布上的颜色，我立刻就记下来了。' },
    { mbti: 'ENFP', label: '元气同行', score: 92, greeting: '今天我们也要一起元气满满地做新娃娃！' },
  ],
  ISTJ: [
    { mbti: 'ESFP', label: '松弛互补', score: 94, greeting: '哈哈别那么一本正经啦，挂两只金铃铛走起路来超可爱！' },
    { mbti: 'ESTP', label: '踏实落地', score: 92, greeting: '工具一字排好，这只果壳半小时就能顺利收尾。' },
    { mbti: 'ISFJ', label: '整齐默契', score: 91, greeting: '线轴和布角我都分类叠好，用起来真顺手。' },
  ],
  ISFJ: [
    { mbti: 'ESFP', label: '暖心伴游', score: 95, greeting: '今天遇到好玩的事啦，快和我一起晒张桌面合照吧！' },
    { mbti: 'ESTP', label: '动静相惜', score: 95, greeting: '刚才去市集发现一颗超圆的黑果，第一时间带回来给你看！' },
    { mbti: 'ISTJ', label: '安稳日常', score: 91, greeting: '针脚对齐、纽扣对称，看着就让人心里踏实。' },
  ],
  ESTJ: [
    { mbti: 'ISFP', label: '质感互补', score: 94, greeting: '按步骤拼好的同时，我在帽边加了一朵干花和浅色蕾丝。' },
    { mbti: 'ISTP', label: '硬核手艺', score: 93, greeting: '香樟木片和榼藤豆荚打孔完毕，直接上蜡线就稳了。' },
    { mbti: 'INTP', label: '理性搭档', score: 91, greeting: '我算过比例，头身比控制在 1:1.2 最稳当。' },
  ],
  ESFJ: [
    { mbti: 'ISFP', label: '色彩同盟', score: 95, greeting: '浅绿和奶油白配碎花边真的太温和了，摸起来像春风。' },
    { mbti: 'ISTP', label: '烟火暖意', score: 93, greeting: '刚打磨完木扣就闻到茶香，你桌角还多留了一块好布头。' },
    { mbti: 'ENFJ', label: '贴心同行', score: 92, greeting: '为每一位新来的小果壳都留好了名牌和小椅子！' },
  ],
  ISTP: [
    { mbti: 'ESFJ', label: '温情点缀', score: 93, greeting: '酷酷的工装围裙旁缝个小碎花布兜，一下就变亲切了！' },
    { mbti: 'ESTJ', label: '实干同伴', score: 93, greeting: '每颗五金件各自就位，这一批手作效率超高。' },
    { mbti: 'ISFP', label: '静默手艺', score: 91, greeting: '看纹路、听木片声，不用多说话也懂彼此的审美。' },
  ],
  ISFP: [
    { mbti: 'ENFJ', label: '轻柔赏识', score: 93, greeting: '你挑的这组淡青绿配细蕾丝太妙了，完全就是画里的小精灵。' },
    { mbti: 'ESFJ', label: '温柔呼应', score: 95, greeting: '帮你泡好热茶啦，我们一起把干花缝在帽檐边吧。' },
    { mbti: 'ESTJ', label: '框架与灵气', score: 94, greeting: '底座和结构放心交给我，配色与氛围你自由发挥。' },
  ],
  ESFP: [
    { mbti: 'ISFJ', label: '暖萌搭子', score: 95, greeting: '慢慢挑颜色不着急，我把你爱的小绒球和蝴蝶结全装盒子里了。' },
    { mbti: 'ISTJ', label: '可爱破冰', score: 94, greeting: '偶遇一只整整齐齐的酷果壳，轻轻碰一下分你一点开心！' },
    { mbti: 'ENFP', label: '双倍热闹', score: 93, greeting: '今天桌面派对开张啦，谁的绒毛卷最蓬松！' },
  ],
};

export function getMbtiMatches(myMbti: string): SquareMatchTarget[] {
  const code = myMbti.toUpperCase();
  const pairs = MBTI_MATCH_PAIRS[code] || MBTI_MATCH_PAIRS.ENFP;
  return pairs.map((p, idx) => {
    const info = PERSONA_SUMMARY_BY_MBTI.get(p.mbti) || ZAKKA_PERSONA_SUMMARIES[0];
    return {
      id: `match_${code}_${p.mbti}_${idx}`,
      mbti: p.mbti,
      dollName: info.defaultDollName,
      personaName: info.personaName,
      label: p.label,
      score: p.score,
      greeting: p.greeting,
      imageUrl: `/assets/personas/zakka_${p.mbti.toLowerCase()}.jpg`,
      demoDollId: info.demoDollId,
    };
  });
}

export function loadSquareState(): SquareState {
  if (typeof window === 'undefined') {
    return { posts: INITIAL_SQUARE_POSTS, bumpedMatchIds: [] };
  }
  try {
    const raw = window.localStorage.getItem(SQUARE_STORAGE_KEY);
    if (!raw) {
      return { posts: INITIAL_SQUARE_POSTS, bumpedMatchIds: [] };
    }
    const parsed = JSON.parse(raw) as Partial<SquareState>;
    const posts = Array.isArray(parsed.posts) && parsed.posts.length > 0
      ? parsed.posts
      : INITIAL_SQUARE_POSTS;
    const bumpedMatchIds = Array.isArray(parsed.bumpedMatchIds)
      ? parsed.bumpedMatchIds.map(String)
      : [];
    return { posts, bumpedMatchIds };
  } catch {
    return { posts: INITIAL_SQUARE_POSTS, bumpedMatchIds: [] };
  }
}

export function saveSquareState(state: SquareState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SQUARE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}
