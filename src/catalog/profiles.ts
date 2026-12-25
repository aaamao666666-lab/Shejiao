import type { Lang } from './i18n';

export * from './travelCatalog';

export interface ProfileMoment {
  id: string;
  location: string;
  days: number;
  en: string;
  zh: string;
}

export interface ProfileComment {
  id: string;
  who: string;
  en?: string;
  zh?: string;
  text?: string;
}

export interface CompanionProfile {
  id: string;
  name: string;
  firstName: string;
  age: number;
  city: string;
  state: string;
  coordinates: string;
  atelierTone: string;
  img: string;
  featured: boolean;
  job: string;
  jobZh: string;
  tags: string[];
  tagsZh: string[];
  about: string;
  aboutZh: string;
  greeting?: string;
  greetingZh?: string;
  zodiacKey?: string;
  personalityNote?: string;
  voiceEnabled?: boolean;
  voiceTriggerTurn?: number;
  moments: ProfileMoment[];
  comments: ProfileComment[];
}

export const PROFILES: CompanionProfile[] = [
  {
    id: 'p1',
    name: 'Vivian',
    firstName: 'Vivian',
    age: 38,
    city: 'Chicago',
    state: 'Illinois',
    coordinates: '41.8781° N, 87.6298° W',
    atelierTone: 'from-[#F2ECE3] to-[#E2D6C5]',
    img: '/assets/aistudio/IMG_9557_c60249de.jpeg',
    featured: true,
    job: 'Brand Marketing Director',
    jobZh: '品牌营销总监',
    tags: ['Art', 'Fine Dining', 'Afternoon Tea', 'Travel', 'Shopping'],
    tagsZh: ['画廊艺术', '精致晚餐', '午后茶叙', '城市漫步', '精品逛街'],
    about:
      'Leads brand marketing for cultural clients in Chicago. Calm, observant, and fond of downtown galleries, jazz evenings, and unhurried dinners.',
    aboutZh:
      '在芝加哥为文化与生活方式品牌担任营销总监。喜欢画廊、爵士乐和市中心的安静晚餐，期待在同城遇见轻松、相互尊重的知己。',
    greeting:
      "Hi, I'm glad to connect. Feel free to tell me what kind of relaxed afternoon tea or dinner meetup you're looking for.",
    greetingZh: '你好，很高兴认识你。可以聊聊你想在这座城市安排怎样轻松的下午茶或晚餐见面。',
    moments: [
      {
        id: 'm1-1',
        location: 'Gold Coast, Chicago',
        days: 1,
        en: 'Candlelight dinner downtown, good wine and longer conversations.',
        zh: '市中心的烛光晚餐，美酒和聊不完的话。',
      },
      {
        id: 'm1-2',
        location: 'River North, Chicago',
        days: 3,
        en: 'Slow brunch on the weekend — mornings are meant to be enjoyed.',
        zh: '周末慢悠悠的早午餐，早晨本来就该被好好享用。',
      },
      {
        id: 'm1-3',
        location: 'Art Institute District, Chicago',
        days: 6,
        en: 'City walk between gallery openings, watching people pass by.',
        zh: '画廊开幕之间的城市散步，看人来人往。',
      },
    ],
    comments: [
      {
        id: 'c1-1',
        who: 'Jordan',
        en: 'Met her at a downtown gallery opening. Conversation was easy and she kept her word about the plan.',
        zh: '在市中心画廊开幕认识的，聊得很轻松，约定的事也很靠谱。',
      },
      {
        id: 'c1-2',
        who: 'Mia',
        en: 'Polite and warm, good taste in jazz and restaurants. The dinner plan came together without any awkwardness.',
        zh: '礼貌又热情，爵士和餐厅品味都很好，一顿饭安排下来一点不尴尬。',
      },
    ],
  },
  {
    id: 'p2',
    name: 'Serena',
    firstName: 'Serena',
    age: 36,
    city: 'Santa Monica',
    state: 'California',
    coordinates: '34.0195° N, 118.4912° W',
    atelierTone: 'from-[#F5EDE4] to-[#E5D4C0]',
    img: '/assets/aistudio/IMG_9534_8d8bcb43.jpeg',
    featured: true,
    job: 'Luxury Hospitality Consultant',
    jobZh: '高端酒店顾问',
    tags: ['Scenic', 'Pets', 'Shopping', 'Resort Suites', 'Travel'],
    tagsZh: ['海岸风景', '萌宠日常', '精品购物', '度假套房', '旅行规划'],
    about:
      'Advises boutique hotels on guest experience in Santa Monica. Loves scenic coastal walks, cozy sunlit mornings with pets, and relaxed weekend shopping.',
    aboutZh:
      '为精品酒店提供宾客体验咨询，热爱海岸旅拍风景、在阳光客厅陪伴小猫小狗，以及周末和闺蜜逛精品店购物。',
    greeting: 'Hello, I enjoy coastal evenings and easy conversation. What brings you to town?',
    greetingZh: '你好，我喜欢海边的夜晚和轻松的聊天，你最近在这边忙什么呢？',
    moments: [
      {
        id: 'm2-1',
        location: 'Santa Monica Pier, CA',
        days: 1,
        en: 'Pier at golden hour — the sea never hurries.',
        zh: '黄金时刻的码头，大海从不会赶路。',
      },
      {
        id: 'm2-2',
        location: 'Montana Ave, Santa Monica',
        days: 3,
        en: 'Saturday latte, taken slowly between boutique visits.',
        zh: '周六的拿铁，逛完小店后慢慢喝完。',
      },
      {
        id: 'm2-3',
        location: 'Malibu Coast, CA',
        days: 5,
        en: 'Sunset dinner by the water, grateful for easy company.',
        zh: '水边的日落晚餐，感谢轻松投缘的知心好友。',
      },
    ],
    comments: [
      {
        id: 'c2-1',
        who: 'Luna',
        en: 'Coastal walk with her felt unhurried and pleasant. She suggested a great spot by the pier.',
        zh: '和她沿海散步很松弛，码头边的店选得特别好。',
      },
      {
        id: 'c2-2',
        who: 'Noah',
        en: 'Great at hospitality details, the brunch she planned was thoughtful and easygoing.',
        zh: '很懂待客细节，安排的早午餐很用心，聊天也轻松。',
      },
    ],
  },
  {
    id: 'p3',
    name: 'Diana',
    firstName: 'Diana',
    age: 40,
    city: 'Boston',
    state: 'Massachusetts',
    coordinates: '42.3601° N, 71.0589° W',
    atelierTone: 'from-[#EAEBE7] to-[#D5D7CE]',
    img: '/assets/aistudio/IMG_9533_545760c8.jpeg',
    featured: true,
    job: 'Interior Stylist',
    jobZh: '空间造型顾问',
    tags: ['Afternoon Tea', 'Cooking', 'Art', 'Scenic', 'Fine Dining'],
    tagsZh: ['花园茶室', '居家烘焙', '空间美学', '公园散步', '精致餐饮'],
    about:
      'Styles private residences and boutique spaces in Boston. Fond of sunlit gardens, quiet tea rooms, classic cinema, and unhurried afternoon conversations.',
    aboutZh:
      '在波士顿为私人住宅与精品空间做软装造型。喜欢花园下午茶、经典老电影、居家烘焙，以及不赶时间的安静长谈。',
    greeting: 'Nice to meet you. I love quiet spaces and long, easy talks.',
    greetingZh: '很高兴认识你。我喜欢安静的空间和从容的长谈。',
    moments: [
      {
        id: 'm3-1',
        location: 'Back Bay, Boston',
        days: 1,
        en: 'Garden tea time — the light breeze made the afternoon soft.',
        zh: '花园茶歇，微风把整个下午吹得很柔软。',
      },
      {
        id: 'm3-2',
        location: 'Beacon Hill, Boston',
        days: 4,
        en: 'A small dessert plate shared with a friend — sweetness is meant to be shared.',
        zh: '和朋友分了一块小蛋糕，甜本来就该一起尝。',
      },
      {
        id: 'm3-3',
        location: 'Public Garden, Boston',
        days: 7,
        en: 'Tree-lined street walk, noticing the light on the brownstones again.',
        zh: '树荫下的街道散步，阳光照在红砖建筑上特别温柔。',
      },
    ],
    comments: [
      {
        id: 'c3-1',
        who: 'Leo',
        en: 'Quiet and elegant company. The tea room pick matched her taste in styling.',
        zh: '安静又有气质，选的茶室和她的造型品味一致。',
      },
      {
        id: 'c3-2',
        who: 'Zoe',
        en: 'We talked about books and films for hours. She listens carefully and replies warmly.',
        zh: '聊了很久书和电影，她很会倾听，回应也得体。',
      },
    ],
  },
  {
    id: 'p4',
    name: 'Michelle',
    firstName: 'Michelle',
    age: 35,
    city: 'New York',
    state: 'New York',
    coordinates: '40.7128° N, 74.0060° W',
    atelierTone: 'from-[#ECE8E1] to-[#D9D1C4]',
    img: '/assets/aistudio/IMG_9530_da635a7b.jpeg',
    featured: true,
    job: 'Fashion Buyer',
    jobZh: '时尚买手',
    tags: ['Shopping', 'Heels', 'Afternoon Tea', 'Art', 'Fine Dining'],
    tagsZh: ['买手店探店', '高跟鞋穿搭', '精品咖啡', '逛画廊', '纽约晚餐'],
    about:
      'Buys ready-to-wear for independent boutiques in Manhattan. Always scouting hidden coffee bars, vintage showrooms, and effortless street style.',
    aboutZh:
      '在纽约为独立精品买手店采购成衣，常在曼哈顿发掘小众咖啡馆、艺术展厅和街头穿搭灵感，说话直爽有趣。',
    greeting: "Hi! I'm always out exploring the city with an iced coffee. Where should we meet?",
    greetingZh: '嗨！我总喜欢端着冰美式在城里到处逛，你平时喜欢去哪一带坐坐？',
    moments: [
      {
        id: 'm4-1',
        location: 'SoHo, New York',
        days: 2,
        en: 'Iced Americano in a quiet green leather booth between showroom appointments.',
        zh: '展厅行程间隙，躲进绿色皮卡座喝一杯冰美式喘口气。',
      },
      {
        id: 'm4-2',
        location: 'West Village, NY',
        days: 5,
        en: 'Afternoon dessert break before heading to the next boutique preview.',
        zh: '下午的甜点补给，逛下一家店前先回甘。',
      },
    ],
    comments: [
      {
        id: 'c4-1',
        who: 'Max',
        en: 'Street style taste is on point, coffee run included. Easy, lively first meetup.',
        zh: '穿搭品味很在线，对纽约的咖啡馆和买手店如数家珍，第一次见面很轻松。',
      },
    ],
  },
  {
    id: 'p5',
    name: 'Grace',
    firstName: 'Grace',
    age: 37,
    city: 'Brooklyn',
    state: 'New York',
    coordinates: '40.6782° N, 73.9442° W',
    atelierTone: 'from-[#F1E8E2] to-[#DECFC5]',
    img: '/assets/aistudio/IMG_9551_279a4391.jpeg',
    featured: true,
    job: 'Gallery Curator',
    jobZh: '画廊策展人',
    tags: ['Art', 'Afternoon Tea', 'Heels', 'Fine Dining', 'Cooking'],
    tagsZh: ['当代艺术', '茶歇阅读', '优雅穿搭', '慢节奏晚餐', '生活美学'],
    about:
      'Curates contemporary shows in Brooklyn. Values museums, classical music, floral arrangements, and thoughtful, unhurried company.',
    aboutZh:
      '在布鲁克林策划当代艺术展览，喜爱博物馆、花艺、古典音乐，以及温柔得体、不急不躁的相处节奏。',
    greeting: 'Hello. I enjoy exhibitions and slow dinners. Tell me about your week.',
    greetingZh: '你好，我喜欢展览和慢节奏晚餐，聊聊你这一周过得怎么样吧。',
    moments: [
      {
        id: 'm5-1',
        location: 'DUMBO, Brooklyn',
        days: 1,
        en: 'Fresh white blossoms arranged at the studio entrance before guests arrived.',
        zh: '客人来前在工作室门口插好了一大瓶白花，心情特别平静。',
      },
      {
        id: 'm5-2',
        location: 'Brooklyn Heights, NY',
        days: 4,
        en: 'Window-side tea break — quiet hours always feel the richest.',
        zh: '靠窗茶歇，安静的时刻最有分量。',
      },
    ],
    comments: [
      {
        id: 'c5-1',
        who: 'Owen',
        en: 'Art conversation was sharp yet gentle. The museum afternoon went by too fast.',
        zh: '聊艺术很有见地又温和，博物馆的下午过得太快。',
      },
    ],
  },
  {
    id: 'p6',
    name: 'Sophia',
    firstName: 'Sophia',
    age: 39,
    city: 'Miami',
    state: 'Florida',
    coordinates: '25.7617° N, 80.1918° W',
    atelierTone: 'from-[#F4EAE3] to-[#E3D1C3]',
    img: '/assets/aistudio/IMG_9535_7edf3981.jpeg',
    featured: true,
    job: 'Creative Director',
    jobZh: '创意总监',
    tags: ['Fine Dining', 'Resort Suites', 'Travel', 'Heels', 'Scenic'],
    tagsZh: ['精致聚餐', '海景套房', '轻松旅行', '晚宴穿搭', '海岸日落'],
    about:
      'Leads a boutique creative studio in Miami. Warm, outgoing, and organized—loves waterfront brunches, art openings, and lively evening dinners.',
    aboutZh:
      '在迈阿密经营独立创意工作室，性格开朗大方、有条理，喜欢海边早午餐、艺术酒会和惬意的露台晚餐。',
    greeting: 'Good to connect. I enjoy dinners out and sunny coastal afternoons.',
    greetingZh: '很高兴联系上你。我喜欢海边阳光、外出晚餐和轻松有趣的聊天。',
    moments: [
      {
        id: 'm6-1',
        location: 'Design District, Miami',
        days: 1,
        en: 'Sunday brunch near the gallery corridor, bright and unhurried.',
        zh: '周日在设计区吃早午餐，明亮又松弛。',
      },
      {
        id: 'm6-2',
        location: 'Miami Beach, FL',
        days: 3,
        en: 'Sunset over the coast — a quiet pause between busy days.',
        zh: '海岸日落，忙碌日子之间最好的停顿。',
      },
    ],
    comments: [
      {
        id: 'c6-1',
        who: 'Miles',
        en: 'Good taste in restaurants, brunch by the ocean was relaxed and conversation flowed effortlessly.',
        zh: '餐厅品味不错，海边早午餐很放松，聊天非常顺畅。',
      },
    ],
  },
  {
    id: 'p7',
    name: 'Isabella',
    firstName: 'Isabella',
    age: 40,
    city: 'Aspen',
    state: 'Colorado',
    coordinates: '39.1911° N, 106.8175° W',
    atelierTone: 'from-[#EAEBE6] to-[#D4D6CC]',
    img: '/assets/aistudio/IMG_9556_47818091.jpeg',
    featured: false,
    job: 'Jewelry Designer',
    jobZh: '珠宝设计师',
    tags: ['Art', 'Scenic', 'Resort Suites', 'Afternoon Tea', 'Travel'],
    tagsZh: ['珠宝与翡翠', '山间风景', '静谧度假', '午后清茶', '慢旅行'],
    about:
      'Designs fine jade and gold jewelry from a mountain studio in Aspen. Calm, tactile, and unhurried—enjoys quiet retreats and fresh alpine air.',
    aboutZh:
      '在阿斯彭山间工作室专注高级珠宝与玉石设计，性格沉稳温润，喜欢安静的雪山度假、品茶和户外散步。',
    greeting: 'Hello. I work from my own studio and value comfortable, unhurried conversations.',
    greetingZh: '你好，我平时在自己的珠宝工作室画图，最看重舒服自在的聊天。',
    moments: [
      {
        id: 'm7-1',
        location: 'Aspen, Colorado',
        days: 2,
        en: 'Tea by the window, sketching gemstone settings in a quiet afternoon.',
        zh: '窗边泡茶，安静下午画珠宝草图。',
      },
    ],
    comments: [
      {
        id: 'c7-1',
        who: 'Hugo',
        en: 'Calm and patient, she spoke gently about jade craftsmanship and mountain trails.',
        zh: '沉稳耐心，聊起翡翠工艺和山间步道时语气特别柔和。',
      },
    ],
  },
  {
    id: 'p8',
    name: 'Natalie',
    firstName: 'Natalie',
    age: 35,
    city: 'Los Angeles',
    state: 'California',
    coordinates: '34.0522° N, 118.2437° W',
    atelierTone: 'from-[#EFEAE2] to-[#DDD2C2]',
    img: '/assets/aistudio/IMG_9528_4c1ba6cc.jpeg',
    featured: false,
    job: 'Luxury PR Manager',
    jobZh: '高端公关经理',
    tags: ['Fine Dining', 'Heels', 'Shopping', 'Art', 'Resort Suites'],
    tagsZh: ['高端晚宴', '优雅穿搭', '品牌私享', '艺术开幕', '精品套房'],
    about:
      'Handles PR for luxury lifestyle brands in Los Angeles. Polished yet candid—loves evening galas, red wine, and easy late-night conversation.',
    aboutZh:
      '在洛杉矶负责高端品牌公关，日常出席画廊开幕与晚宴，私下却很随性爱笑，喜欢美酒与轻松对话。',
    greeting: "Hi, it's nice to meet you. Shall we start with a coffee or evening dinner?",
    greetingZh: '嗨，很高兴认识你。先从一杯咖啡还是晚餐聊起？',
    moments: [
      {
        id: 'm8-1',
        location: 'Beverly Hills, LA',
        days: 1,
        en: 'Brand opening dinner, candlelight and warm conversation.',
        zh: '品牌开幕晚宴，烛光与轻松的寒暄。',
      },
    ],
    comments: [
      {
        id: 'c8-1',
        who: 'Drew',
        en: 'Wine and live music picks were great. Easy to talk to over dinner.',
        zh: '美酒和餐厅选得很好，晚餐时聊得很自然。',
      },
    ],
  },
  {
    id: 'p9',
    name: 'Hazel',
    firstName: 'Hazel',
    age: 38,
    city: 'Portland',
    state: 'Oregon',
    coordinates: '45.5152° N, 122.6784° W',
    atelierTone: 'from-[#EAECE8] to-[#D2D8CE]',
    img: '/assets/aistudio/IMG_9527_65a1836a.jpeg',
    featured: false,
    job: 'Landscape Architect',
    jobZh: '景观设计师',
    tags: ['Scenic', 'Pets', 'Afternoon Tea', 'Cooking', 'Travel'],
    tagsZh: ['公园花园', '植物萌宠', '慢咖啡', '家常料理', '滨水漫步'],
    about:
      'Designs public gardens and botanical parks in Portland. Gentle, outdoorsy, and grounded—loves greenery, park benches, and slow drip coffee.',
    aboutZh:
      '在波特兰设计公共花园与城市绿地，热爱植物、公园散步和慢节奏手冲咖啡，聊天像老朋友一样自在。',
    greeting: "Hi! I'm often outdoors in the gardens on weekends. Do you prefer parks or the waterfront?",
    greetingZh: '嗨！周末我常在公园和花园里转转，你更喜欢林荫步道还是水边？',
    moments: [
      {
        id: 'm9-1',
        location: 'Washington Park, Portland',
        days: 2,
        en: 'Sunlit park bench after the morning rain, greenery washed fresh.',
        zh: '晨雨后在公园长椅晒太阳，绿植被洗得发亮。',
      },
    ],
    comments: [
      {
        id: 'c9-1',
        who: 'Rowan',
        en: 'Trail walk after rain was refreshing, she knows every quiet green space in town.',
        zh: '雨后散步很清爽，她对波特兰安静的绿地路线很熟。',
      },
    ],
  },
  {
    id: 'p10',
    name: 'Chloe',
    firstName: 'Chloe',
    age: 39,
    city: 'Austin',
    state: 'Texas',
    coordinates: '30.2672° N, 97.7431° W',
    atelierTone: 'from-[#F3EAE2] to-[#E1D2C3]',
    img: '/assets/aistudio/IMG_9532_7bf82c19.jpeg',
    featured: false,
    job: 'Wellness Coach',
    jobZh: '健康生活顾问',
    tags: ['Cooking', 'Afternoon Tea', 'Scenic', 'Pets', 'Travel'],
    tagsZh: ['健康料理', '早茶静心', '晨跑散步', '轻松生活', '周末出行'],
    about:
      'Guides clients on balanced daily habits in Austin. Warm, pragmatic, and encouraging—loves morning tea, lakeside trails, and genuine unhurried meetups.',
    aboutZh:
      '在奥斯汀辅导客户建立均衡舒适的生活方式，温和真诚又带点幽默感，期待从容不紧绷的见面。',
    greeting: "Hello. I'm here for slow, comfortable conversations and easy meetups.",
    greetingZh: '你好，平时喜欢早茶、散步和从容舒服的聊天，你最近忙吗？',
    moments: [
      {
        id: 'm10-1',
        location: 'Lady Bird Lake, Austin',
        days: 2,
        en: 'Morning tea and journaling before a lakeside walk.',
        zh: '晨间泡茶写几行随笔，然后去湖边散散步。',
      },
    ],
    comments: [
      {
        id: 'c10-1',
        who: 'Willow',
        en: 'Gentle and encouraging, the tea meetup felt balanced with zero pressure.',
        zh: '温和真诚，茶歇见面非常平衡舒服，一点没有压力。',
      },
    ],
  },
  {
    id: 'p11',
    name: 'Audrey',
    firstName: 'Audrey',
    age: 40,
    city: 'Nashville',
    state: 'Tennessee',
    coordinates: '36.1627° N, 86.7816° W',
    atelierTone: 'from-[#F1EDE4] to-[#E0D7C5]',
    img: '/assets/aistudio/IMG_9526_e99b187d.jpeg',
    featured: false,
    job: 'Private Event Planner',
    jobZh: '私人活动策划',
    tags: ['Fine Dining', 'Shopping', 'Afternoon Tea', 'Art', 'Resort Suites'],
    tagsZh: ['私宴策划', '花艺设计', '现场音乐', '午后茶歇', '精品酒店'],
    about:
      'Plans intimate private dinners and celebrations in Nashville. Poised, organized, and warm—loves live acoustic music, floral styling, and long talks.',
    aboutZh:
      '在纳什维尔策划私人晚宴与小型庆典，有条理又亲切大方，喜欢花艺设计、现场音乐和投缘的长谈。',
    greeting: 'Nice to meet you. I enjoy planning cozy gatherings and easy nights out.',
    greetingZh: '很高兴认识你。我喜欢策划精致的小聚，也喜欢轻松自在的夜晚散步。',
    moments: [
      {
        id: 'm11-1',
        location: 'Belle Meade, Nashville',
        days: 1,
        en: 'Dinner party styling, candlelight and linen napkins.',
        zh: '晚宴布置，烛光和亚麻餐巾配鲜花。',
      },
    ],
    comments: [
      {
        id: 'c11-1',
        who: 'Daisy',
        en: 'Organized and warm, floral taste is elegant. Easy and pleasant to meet up with.',
        zh: '有条理又热情，花艺品味很优雅，相处起来非常自在。',
      },
    ],
  },
];

export const US_STATES: string[] = Array.from(new Set(PROFILES.map((p) => p.state)));

export const FILTER_INTERESTS: Array<{ key: string; en: string; zh: string }> = [
  { key: 'Fine Dining', en: 'Fine Dining', zh: '精致晚餐' },
  { key: 'Afternoon Tea', en: 'Afternoon Tea', zh: '午后茶叙' },
  { key: 'Art', en: 'Art & Galleries', zh: '艺术画廊' },
  { key: 'Travel', en: 'Travel', zh: '度假出行' },
  { key: 'Resort Suites', en: 'Resort Suites', zh: '精品套房' },
  { key: 'Scenic', en: 'Scenic Walks', zh: '海滨风景' },
  { key: 'Cooking', en: 'Home Cooking', zh: '烘焙与烹饪' },
  { key: 'Pets', en: 'Pets & Garden', zh: '萌宠与花艺' },
  { key: 'Shopping', en: 'Shopping', zh: '精品逛街' },
  { key: 'Heels', en: 'Evening Style', zh: '晚宴穿搭' },
];

export function profileJob(p: CompanionProfile, lang: Lang): string {
  return lang === 'zh' ? p.jobZh : p.job;
}

export function profileTags(p: CompanionProfile, lang: Lang): string[] {
  return lang === 'zh' ? p.tagsZh : p.tags;
}

export function profileAbout(p: CompanionProfile, lang: Lang): string {
  return lang === 'zh' ? p.aboutZh : p.about;
}

const BLOCKED_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'porn', 'nude', 'sex', '操你', '傻逼', '约炮'];

export function containsInappropriateLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return BLOCKED_WORDS.some((w) => lower.includes(w));
}

export function scoreProfiles(
  prefs: { city?: string; interests?: string[]; tags?: string[]; query?: string },
  limit = 4,
  pool: CompanionProfile[] = PROFILES
): CompanionProfile[] {
  const cityLower = (prefs.city || '').trim().toLowerCase();
  const qLower = (prefs.query || '').trim().toLowerCase();
  const wantedTags = [...(prefs.interests || []), ...(prefs.tags || [])].map((t) => t.toLowerCase());

  const scored = pool.map((p) => {
    let score = p.featured ? 2 : 0;
    if (cityLower && (p.city.toLowerCase().includes(cityLower) || p.state.toLowerCase().includes(cityLower))) {
      score += 10;
    }
    const allTags = [...p.tags, ...p.tagsZh].map((t) => t.toLowerCase());
    for (const wt of wantedTags) {
      if (allTags.some((t) => t.includes(wt) || wt.includes(t))) score += 4;
    }
    if (qLower) {
      const hay = `${p.name} ${p.city} ${p.state} ${p.job} ${p.jobZh} ${p.about} ${p.aboutZh} ${allTags.join(' ')}`.toLowerCase();
      if (hay.includes(qLower)) score += 6;
    }
    return { p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.p);
}
