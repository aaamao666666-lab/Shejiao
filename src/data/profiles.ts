import type { Lang } from './i18n';

export interface ProfileComment {
  id: string;
  who: string;
  en?: string;
  zh?: string;
  text?: string;
}

export interface ProfileMoment {
  id: string;
  days: number;
  en: string;
  zh: string;
  location: string;
  image?: string;
}

export interface CompanionProfile {
  id: string;
  firstName: string;
  name: string;
  age: number;
  job: string;
  jobZh: string;
  state: string;
  city: string;
  coordinates: string;
  tags: string[];
  tagsZh: string[];
  img?: string;
  atelierTone: string;
  gallery?: string[];
  about: string;
  aboutZh: string;
  greeting: string;
  greetingZh: string;
  comments: ProfileComment[];
  moments: ProfileMoment[];
  featured: boolean;
}

const PORTRAITS = {
  p1: '/assets/aistudio/IMG_9557_c60249de.jpeg',
  p1b: '/assets/aistudio/IMG_9530_da635a7b.jpeg',
  p2: '/assets/aistudio/IMG_9534_8d8bcb43.jpeg',
  p2b: '/assets/aistudio/IMG_9531_e5874991.jpeg',
  p2c: '/assets/aistudio/IMG_9554_b92f08f1.jpeg',
  p3: '/assets/aistudio/IMG_9533_545760c8.jpeg',
  p3b: '/assets/aistudio/IMG_9555_f0a9cbad.jpeg',
  p4: '/assets/aistudio/IMG_9530_da635a7b.jpeg',
  p4b: '/assets/aistudio/IMG_9553_fd1d8b62.jpeg',
  p4c: '/assets/aistudio/IMG_9525_5caf2da9.jpeg',
  p5: '/assets/aistudio/IMG_9551_279a4391.jpeg',
  p5b: '/assets/aistudio/IMG_9550_2378f600.jpeg',
  p6: '/assets/aistudio/IMG_9528_4c1ba6cc.jpeg',
  p6b: '/assets/aistudio/IMG_9549_fb7c3cf8.jpeg',
  p6c: '/assets/aistudio/IMG_9529_baf4b045.jpeg',
  p7: '/assets/aistudio/IMG_9556_47818091.jpeg',
  p8: '/assets/aistudio/IMG_9535_7edf3981.jpeg',
  p9: '/assets/aistudio/IMG_9527_65a1836a.jpeg',
  p10: '/assets/aistudio/IMG_9532_7bf82c19.jpeg',
  p10b: '/assets/aistudio/IMG_9526_e99b187d.jpeg',
  p11: '/assets/aistudio/IMG_9552_d4c18e72.jpeg',
};

const MOMENT_IMAGES = {
  heels: '/src/assets/images/moment_heels_fashion_1797558442853.jpg',
  scenic: '/src/assets/images/moment_scenic_travel_1797558444709.jpg',
  pets: '/src/assets/images/moment_pets_cozy_1797558444196.jpg',
  shopping: '/src/assets/images/moment_boutique_shopping_1797558441858.jpg',
  cooking: '/src/assets/images/moment_home_cooking_1797558444662.jpg',
  tea: '/src/assets/images/moment_afternoon_tea_1797558443041.jpg',
  dining: '/src/assets/images/studio_fine_dining_1797556675790.jpg',
  hotel: '/src/assets/images/studio_hotel_suite_1797556673192.jpg',
  sight: '/src/assets/images/studio_sight_gallery_1797556674209.jpg',
  wardrobe: '/src/assets/images/studio_travel_wardrobe_1797556676667.jpg',
  flight: '/src/assets/images/studio_flight_cabin_1797556673240.jpg',
  gift: '/src/assets/images/studio_gift_curation_1797556673361.jpg',
};

export const PROFILES: CompanionProfile[] = [
  {
    id: 'p1',
    firstName: 'Vivian',
    name: 'Vivian',
    age: 38,
    job: 'Brand Marketing Director',
    jobZh: '品牌营销总监',
    state: 'Illinois',
    city: 'Chicago',
    coordinates: '41.8781° N · 87.6298° W',
    tags: ['Art Galleries', 'Heels & Tailoring', 'Fine Dining', 'Afternoon Tea', 'Museums', 'Travel Scenery'],
    tagsZh: ['画廊看展', '丝袜高跟穿搭', '精致美食', '庭院下午茶', '博物馆', '旅行风景'],
    img: PORTRAITS.p1,
    atelierTone: 'from-[#EAE4D9] to-[#D8CFC0]',
    gallery: [PORTRAITS.p1, PORTRAITS.p1b, PORTRAITS.p5],
    about:
      'Leads brand marketing for cultural clients, enjoys heels and tailored coats, afternoon tea, jazz, and scenic weekend getaways.',
    aboutZh:
      '为文化类客户负责品牌营销，偏爱风衣丝袜高跟的优雅穿搭、庭院下午茶与城市旅拍，期待在同城遇见从容、互相尊重的陪伴。',
    greeting:
      "Hi, I'm glad to connect. Feel free to tell me what kind of relaxed afternoon tea or dinner meetup you're looking for.",
    greetingZh: '你好，很高兴认识你。可以聊聊你想在这座城市安排下午茶、看展还是晚餐见面。',
    comments: [
      {
        id: 'c1',
        who: 'Jordan',
        en: 'Met her at a downtown gallery opening. Effortless poise, sharp taste, and very attentive.',
        zh: '在市中心画廊开幕认识的，气质优雅从容，约定的细节也很靠谱。',
      },
      {
        id: 'c2',
        who: 'Mia',
        en: 'Polite and warm, great taste in dining and afternoon tea. The evening came together naturally.',
        zh: '礼貌又热情，对餐厅和下午茶品味极佳，一顿晚餐自然舒心。',
      },
    ],
    moments: [
      {
        id: 'm1',
        days: 1,
        location: 'Oak Street · Chicago',
        image: MOMENT_IMAGES.heels,
        en: 'Camel trench coat, sheer black stockings, and classic stilettos on the afternoon walk to a boutique preview.',
        zh: '午后出门赴品牌沙龙，风衣搭配黑丝与尖头高跟鞋走在石板街上，状态很松弛。',
      },
      {
        id: 'm2',
        days: 3,
        location: 'Gold Coast · Chicago',
        image: MOMENT_IMAGES.tea,
        en: 'Three-tier porcelain afternoon tea on the sunlit garden terrace with white roses and warm scones.',
        zh: '晴朗午后约在花园露台喝三层塔下午茶，配白玫瑰与现烤司康。',
      },
      {
        id: 'm3',
        days: 6,
        location: 'River North · Chicago',
        image: MOMENT_IMAGES.dining,
        en: 'Candlelit dinner with crisp Burgundy and three hours of unhurried conversation.',
        zh: '晚间精致主厨料理配红酒，慢下来享受三小时的舒心长谈。',
      },
    ],
    featured: true,
  },
  {
    id: 'p2',
    firstName: 'Serena',
    name: 'Serena',
    age: 37,
    job: 'Luxury Hospitality Consultant',
    jobZh: '高端酒店顾问',
    state: 'California',
    city: 'Santa Monica',
    coordinates: '34.0195° N · 118.4912° W',
    tags: ['Coastal Travel', 'Pets & Cats', 'Fine Dining', 'Boutique Shopping', 'Afternoon Tea', 'Resort Suites'],
    tagsZh: ['海滨旅行风景', '养猫养狗', '精致美食', '精品购物', '露台下午茶', '度假酒店'],
    img: PORTRAITS.p2,
    atelierTone: 'from-[#EDE5D7] to-[#DFD3C0]',
    gallery: [PORTRAITS.p2, PORTRAITS.p2b, PORTRAITS.p2c],
    about:
      'Advises boutique hotels on guest experience, loves coastal cliffside travel, raising cats and puppies at home, and boutique shopping.',
    aboutZh: '为精品酒店提供宾客体验咨询，热爱海岸旅拍风景、在阳光客厅陪伴小猫小狗，以及周末和闺蜜逛精品店购物。',
    greeting: 'Hello, I enjoy coastal scenic walks, travel, and quiet home cooking. What brings you to town?',
    greetingZh: '你好，我喜欢海边风景散步、旅行度假和居家做饭，你这次来这边是？',
    comments: [
      {
        id: 'c4',
        who: 'Luna',
        en: 'Coastal walk with her felt unhurried and pleasant. She chose a memorable terrace overlooking the sea.',
        zh: '和她沿海散步很松弛，挑的海景露台特别美。',
      },
    ],
    moments: [
      {
        id: 'm4',
        days: 1,
        location: 'Amalfi Coast · Travel Diary',
        image: MOMENT_IMAGES.scenic,
        en: 'Golden hour over the turquoise bay and cliffside sailboats — travel scenery that resets everything.',
        zh: '上次海湾度假拍下的金色夕阳与帆船海岸风景，看海总能瞬间治愈心情。',
      },
      {
        id: 'm5',
        days: 4,
        location: 'Ocean Avenue · Santa Monica',
        image: MOMENT_IMAGES.pets,
        en: 'Sunday morning on the linen sofa with my British Shorthair cat and golden retriever puppy napping side by side.',
        zh: '周末清晨家里最温暖的画面：蓝猫和小金毛在亚麻沙发上靠在一起打盹。',
      },
      {
        id: 'm5b',
        days: 7,
        location: 'Montana Ave · Santa Monica',
        image: MOMENT_IMAGES.shopping,
        en: 'Picked up new silk blouses and cashmere layers for the upcoming coastal trip.',
        zh: '趁下午逛街为下一趟旅行选了几件真丝衬衫和羊绒外套，收获满满。',
      },
    ],
    featured: true,
  },
  {
    id: 'p3',
    firstName: 'Diana',
    name: 'Diana',
    age: 41,
    job: 'Interior Stylist',
    jobZh: '空间造型顾问',
    state: 'Massachusetts',
    city: 'Boston',
    coordinates: '42.3601° N · 71.0589° W',
    tags: ['Home Cooking', 'Afternoon Tea', 'Pets', 'Heels & Style', 'Interior Design', 'Travel'],
    tagsZh: ['居家做饭', '下午茶', '宠物日常', '优雅穿搭', '空间美学', '风景旅行'],
    img: PORTRAITS.p3,
    atelierTone: 'from-[#E5E2DC] to-[#D4CFC5]',
    gallery: [PORTRAITS.p3, PORTRAITS.p3b, PORTRAITS.p7],
    about:
      'Styles private residences and boutique spaces, enjoys cooking salmon and wine dinners at home, afternoon tea, and quiet pets.',
    aboutZh: '专注于私人住宅与精品空间造型，喜欢亲手下厨做饭招待朋友、在院子里喝下午茶，也喜欢和小猫小狗度过安静周末。',
    greeting: 'Nice to meet you. I love home-cooked meals, afternoon tea, and thoughtful talks.',
    greetingZh: '很高兴认识你。我喜欢亲手做一桌美食、喝下午茶与从容的长谈。',
    comments: [
      {
        id: 'c6',
        who: 'Leo',
        en: 'Quiet, poised company. Her sense of hospitality and culinary warmth are memorable.',
        zh: '安静优雅，对厨艺与空间审美都很有想法。',
      },
    ],
    moments: [
      {
        id: 'm6',
        days: 1,
        location: 'Beacon Hill · Boston',
        image: MOMENT_IMAGES.cooking,
        en: 'Pan-seared herb salmon with asparagus and two glasses of chilled white wine — tonight’s home kitchen menu.',
        zh: '今晚自己下厨煎了香草三文鱼配芦笋，再倒两杯冰镇白葡萄酒，居家做饭很有幸福感。',
      },
      {
        id: 'm7',
        days: 4,
        location: 'Back Bay · Boston',
        image: MOMENT_IMAGES.tea,
        en: 'Afternoon tea with berry tartlets and warm scones after wrapping up an interior styling consultation.',
        zh: '忙完空间设计方案后约闺蜜享用了莓果挞和三层下午茶，甜蜜又解压。',
      },
      {
        id: 'm7b',
        days: 8,
        location: 'Newbury Street · Boston',
        image: PORTRAITS.p3b,
        en: 'Evening portrait before heading out for a quiet gallery dinner.',
        zh: '晚上出门赴画廊晚餐前的近照记录，简单优雅的状态最舒服。',
      },
    ],
    featured: true,
  },
  {
    id: 'p4',
    firstName: 'Michelle',
    name: 'Michelle',
    age: 36,
    job: 'Fashion Buyer',
    jobZh: '时尚买手',
    state: 'New York',
    city: 'New York',
    coordinates: '40.7233° N · 74.0030° W',
    tags: ['Boutique Shopping', 'Heels & Stockings', 'Wardrobe Styling', 'Fine Dining', 'Travel', 'Coffee'],
    tagsZh: ['精品购物', '丝袜高跟鞋', '服装搭配', '美食探店', '旅拍风景', '咖啡'],
    img: PORTRAITS.p4,
    atelierTone: 'from-[#EBE4DA] to-[#DACFBE]',
    gallery: [PORTRAITS.p4, PORTRAITS.p4b, PORTRAITS.p4c],
    about:
      'Buys ready-to-wear for independent boutiques in Manhattan, loves sheer hosiery and stiletto pairings, wardrobe curation, and dining.',
    aboutZh: '在曼哈顿为精品买手店采购成衣系列，热衷风衣丝袜高跟穿搭、时装逛街购物与城市精致餐厅探店。',
    greeting: "Hi! I'm always scouting boutiques and great dining rooms around Manhattan. Where should we meet?",
    greetingZh: '嗨！我经常在曼哈顿逛精品店与特色餐厅，约在哪一家见面好？',
    comments: [
      {
        id: 'c8',
        who: 'Ruby',
        en: 'Impeccable fashion sense and effortless confidence. Her SoHo boutique picks are spot-on.',
        zh: '穿搭审美极好，在 SoHo 挑的买手店与咖啡馆都很赞。',
      },
    ],
    moments: [
      {
        id: 'm8',
        days: 1,
        location: 'SoHo · New York',
        image: MOMENT_IMAGES.shopping,
        en: 'Afternoon showroom shopping — curated silk shirts, tailored wool coats, and fresh cream gift bags.',
        zh: '下午在买手店试穿新款真丝衬衫与羊绒大衣，拎着购物袋满载而归。',
      },
      {
        id: 'm9',
        days: 3,
        location: 'Fifth Avenue · New York',
        image: MOMENT_IMAGES.heels,
        en: 'Stepping between afternoon meetings in tailored camel outerwear, sheer stockings, and sharp black heels.',
        zh: '穿驼色风衣搭丝袜高跟走在街头，利落优雅，质感永远藏在细节里。',
      },
      {
        id: 'm9b',
        days: 6,
        location: 'West Village · New York',
        image: MOMENT_IMAGES.wardrobe,
        en: 'Packing linen pieces and evening accessories for a quick weekend coastal trip.',
        zh: '周末短途出行前整理好旅行衣橱穿搭，每套都轻盈实穿。',
      },
    ],
    featured: true,
  },
  {
    id: 'p5',
    firstName: 'Grace',
    name: 'Grace',
    age: 39,
    job: 'Gallery Curator',
    jobZh: '画廊策展人',
    state: 'New York',
    city: 'Brooklyn',
    coordinates: '40.7033° N · 73.9881° W',
    tags: ['Art Exhibitions', 'Pets & Cats', 'Afternoon Tea', 'Travel Scenery', 'Home Cooking', 'Classical Music'],
    tagsZh: ['艺术看展', '小猫小狗', '午后茶歇', '旅行风景', '下厨做饭', '古典音乐'],
    img: PORTRAITS.p5,
    atelierTone: 'from-[#E9E6DF] to-[#D9D4C9]',
    gallery: [PORTRAITS.p5, PORTRAITS.p5b, PORTRAITS.p8],
    about:
      'Curates contemporary art exhibitions in Brooklyn, loves spending mornings with her pets, scenic travel, and intimate gallery visits.',
    aboutZh: '在布鲁克林策划当代艺术展，喜欢清晨陪小猫小狗晒太阳、外出看展旅行与品尝精致美食。',
    greeting: 'Hello. I enjoy exhibitions, afternoon tea, and slow dinners. Tell me about your week.',
    greetingZh: '你好，我喜欢看展、下午茶与慢节奏晚餐，聊聊你这周过得如何？',
    comments: [
      {
        id: 'c10',
        who: 'Owen',
        en: 'Thoughtful art insights and gentle demeanor. Our museum afternoon flew by.',
        zh: '对艺术见解细腻温和，一起看展的下午很舒心。',
      },
    ],
    moments: [
      {
        id: 'm10',
        days: 1,
        location: 'Brooklyn Heights · New York',
        image: MOMENT_IMAGES.pets,
        en: 'Before heading to the gallery, my kitten and golden puppy always claim the sunlit corner of the couch.',
        zh: '去画廊布展前，家里的小猫和小金毛总是霸占阳光最好的沙发一角。',
      },
      {
        id: 'm11',
        days: 4,
        location: 'DUMBO · Brooklyn',
        image: MOMENT_IMAGES.sight,
        en: 'Quiet morning preview inside the sunlit limestone exhibition hall.',
        zh: '展厅开幕前的清晨空镜，建筑光影配上雕塑让人特别平静。',
      },
      {
        id: 'm11b',
        days: 7,
        location: 'Amalfi · Summer Archive',
        image: MOMENT_IMAGES.scenic,
        en: 'Still thinking about this cliffside sea view from my last coastal trip.',
        zh: '翻看上次海岸旅行的风景照片，海风与落日永远看不腻。',
      },
    ],
    featured: true,
  },
  {
    id: 'p6',
    firstName: 'Sophia',
    name: 'Sophia',
    age: 38,
    job: 'Creative Director',
    jobZh: '创意总监',
    state: 'Florida',
    city: 'Miami',
    coordinates: '25.7907° N · 80.1300° W',
    tags: ['Fine Dining', 'Heels & Dresses', 'Travel Suites', 'Shopping', 'Live Music', 'Afternoon Tea'],
    tagsZh: ['美食餐厅', '丝袜高跟穿搭', '度假酒店', '精品购物', '现场音乐', '露台下午茶'],
    img: PORTRAITS.p6,
    atelierTone: 'from-[#EDE4D8] to-[#DDD0BE]',
    gallery: [PORTRAITS.p6, PORTRAITS.p6b, PORTRAITS.p6c],
    about:
      'Leads a boutique creative studio in Miami, warm and sociable, loves fine dining, dressing up in heels, and luxury seaside stays.',
    aboutZh: '在迈阿密主理精品创意工作室，开朗优雅，热爱美食餐厅探店、高跟鞋晚装穿搭与滨海度假旅行。',
    greeting: 'Good to connect. I enjoy candlelit dinners, live music, and relaxed coastal travel.',
    greetingZh: '很高兴联系上你。我喜欢烛光美食晚餐、现场音乐与轻松的海岸旅行。',
    comments: [
      {
        id: 'c12',
        who: 'Nora',
        en: 'Warm, stylish, and easygoing. The dining room she picked had wonderful ambiance.',
        zh: '热情优雅、品味出众，挑的餐厅氛围感满分。',
      },
    ],
    moments: [
      {
        id: 'm12',
        days: 2,
        location: 'Design District · Miami',
        image: MOMENT_IMAGES.dining,
        en: 'Candlelit dinner with red wine and seasonal tasting courses after a creative launch.',
        zh: '项目收官后的晚间美食时间，红酒配精致料理，微醺惬意。',
      },
      {
        id: 'm13',
        days: 5,
        location: 'Bal Harbour · Miami',
        image: MOMENT_IMAGES.heels,
        en: 'Classic heels and sheer hosiery for a sunny afternoon boutique stroll.',
        zh: '阳光很好的下午换上高跟鞋与丝袜出门逛街，心情也跟着明媚。',
      },
      {
        id: 'm13b',
        days: 8,
        location: 'Miami Beach · Florida',
        image: MOMENT_IMAGES.hotel,
        en: 'Sunlit ocean-breeze suite weekend — best way to recharge.',
        zh: '周末入住海景套房度假，吹吹海风彻底放松。',
      },
    ],
    featured: true,
  },
  {
    id: 'p7',
    firstName: 'Isabella',
    name: 'Isabella',
    age: 42,
    job: 'Jewelry Designer',
    jobZh: '珠宝设计师',
    state: 'Colorado',
    city: 'Aspen',
    coordinates: '39.1911° N · 106.8175° W',
    tags: ['Scenic Travel', 'Home Cooking', 'Gifts & Fragrance', 'Afternoon Tea', 'Pets'],
    tagsZh: ['风景旅游', '居家做饭', '香氛礼品', '下午茶', '养猫养狗'],
    img: PORTRAITS.p7,
    atelierTone: 'from-[#E5E2DB] to-[#CFC9BC]',
    gallery: [PORTRAITS.p7, PORTRAITS.p11],
    about:
      'Designs fine jewelry in a sunlit studio, serene and attentive, loves scenic mountain & coastal trips, cooking at home, and artisan gifts.',
    aboutZh: '在工作室从事高级珠宝设计，温婉细腻，热爱风景旅游、亲手下厨做饭与挑选精致香氛礼物。',
    greeting: 'Hello. I value unhurried conversations, travel scenery, and cozy home dinners.',
    greetingZh: '你好，我看重舒缓从容的对话、旅途风景与温馨的居家美食。',
    comments: [
      {
        id: 'c14',
        who: 'Hugo',
        en: 'Poised and genuine. Walking and talking with her felt completely restorative.',
        zh: '沉稳真诚，聊天与同行都非常治愈。',
      },
    ],
    moments: [
      {
        id: 'm14',
        days: 2,
        location: 'Coastal Retreat · Vacation',
        image: MOMENT_IMAGES.scenic,
        en: 'Escaped the studio for clear turquoise waters and cliffside sunsets.',
        zh: '暂别工作去海边看日落海湾风景，蓝绿海水让人心情开阔。',
      },
      {
        id: 'm14b',
        days: 5,
        location: 'Aspen Studio · Colorado',
        image: MOMENT_IMAGES.cooking,
        en: 'Slow-cooked dinner at home with fresh herbs, lemon, and crisp white wine.',
        zh: '周末在家慢慢备菜下厨，煎三文鱼配柠檬芦笋和白葡萄酒。',
      },
      {
        id: 'm14c',
        days: 9,
        location: 'Aspen · Colorado',
        image: MOMENT_IMAGES.gift,
        en: 'Curated stoneware candles, white flowers, and silk ribbons for a friend’s birthday dinner.',
        zh: '为朋友准备的生日香氛蜡烛与鲜花伴手礼，生活需要小小的仪式感。',
      },
    ],
    featured: false,
  },
  {
    id: 'p8',
    firstName: 'Natalie',
    name: 'Natalie',
    age: 35,
    job: 'Luxury PR Manager',
    jobZh: '高端公关经理',
    state: 'California',
    city: 'Los Angeles',
    coordinates: '34.0522° N · 118.2437° W',
    tags: ['Boutique Shopping', 'Heels & Fashion', 'Fine Dining', 'Afternoon Tea', 'Travel'],
    tagsZh: ['服装购物', '丝袜高跟', '美食探店', '下午茶', '旅行'],
    img: PORTRAITS.p8,
    atelierTone: 'from-[#EAE3D8] to-[#D6CBB8]',
    gallery: [PORTRAITS.p8, PORTRAITS.p6b],
    about:
      'Handles PR for luxury design houses in Los Angeles, loves boutique wardrobe shopping, stiletto styling, and elegant dining.',
    aboutZh: '在洛杉矶负责高端品牌公关，热衷服装选购、丝袜高跟鞋造型搭配与高品质美食沙龙。',
    greeting: "Hi, it's lovely to meet you. Shall we start with afternoon tea or dinner?",
    greetingZh: '嗨，很高兴认识你。先约个花园下午茶还是晚餐呢？',
    comments: [
      {
        id: 'c15',
        who: 'Scarlett',
        en: 'Polished and gracious at every gathering. Easy to talk with over wine.',
        zh: '每次见面都优雅得体，聊天氛围轻松愉悦。',
      },
    ],
    moments: [
      {
        id: 'm15',
        days: 2,
        location: 'Rodeo & Melrose · Los Angeles',
        image: MOMENT_IMAGES.shopping,
        en: 'Weekend wardrobe refresh — trying on silk blouses and tailored coats at a favorite boutique.',
        zh: '周末逛精品店挑了新季真丝上衣与大衣，买到合心意的衣服特别开心。',
      },
      {
        id: 'm15b',
        days: 5,
        location: 'Beverly Hills · Los Angeles',
        image: MOMENT_IMAGES.heels,
        en: 'Sheer dark stockings and pointed heels on the way to a twilight reception.',
        zh: '赴晚宴活动前的穿搭记录：风衣、黑丝与细高跟永远是不会出错的经典。',
      },
      {
        id: 'm15c',
        days: 8,
        location: 'West Hollywood · Los Angeles',
        image: PORTRAITS.p6b,
        en: 'After-hours portrait following a brand salon.',
        zh: '品牌活动结束后的生活记录，保持从容微笑。',
      },
    ],
    featured: false,
  },
  {
    id: 'p9',
    firstName: 'Hazel',
    name: 'Hazel',
    age: 40,
    job: 'Landscape Architect',
    jobZh: '景观设计师',
    state: 'Oregon',
    city: 'Portland',
    coordinates: '45.5152° N · 122.6784° W',
    tags: ['Pets & Dogs', 'Afternoon Tea', 'Travel Scenery', 'Home Cooking', 'Gardens'],
    tagsZh: ['养小猫小狗', '花园下午茶', '旅行风景', '做饭美食', '园艺'],
    img: PORTRAITS.p9,
    atelierTone: 'from-[#E2E5DE] to-[#CBD0C4]',
    gallery: [PORTRAITS.p9, PORTRAITS.p3],
    about:
      'Designs private gardens and waterfront parks, adores golden retriever puppies and cats, garden afternoon tea, and scenic escapes.',
    aboutZh: '专注庭院景观设计，家里养着可爱的小猫和小金毛，最喜欢花园下午茶、户外旅游风景与下厨做菜。',
    greeting: "Hi! My weekends are split between garden tea, my pets, and scenic walks.",
    greetingZh: '嗨！我的周末基本都在花园喝茶、陪猫狗玩耍和看风景中度过。',
    comments: [
      {
        id: 'c16',
        who: 'Rowan',
        en: 'A walk through the rose garden and afternoon tea with her felt calm and unhurried.',
        zh: '和她一起逛花园喝下午茶非常惬意松弛。',
      },
    ],
    moments: [
      {
        id: 'm16',
        days: 1,
        location: 'Pearl District · Portland',
        image: MOMENT_IMAGES.pets,
        en: 'Rainy morning indoors — both the kitten and puppy fell asleep curled on the sofa.',
        zh: '雨天最治愈的事就是窝在家里，看小猫和小狗在沙发上一起睡着。',
      },
      {
        id: 'm16b',
        days: 4,
        location: 'Garden Terrace · Portland',
        image: MOMENT_IMAGES.tea,
        en: 'Fresh white garden roses, macarons, and black tea in the backyard sunlight.',
        zh: '周末摆了一桌白玫瑰、马卡龙和红茶，在家享受庭院下午茶时光。',
      },
      {
        id: 'm16c',
        days: 7,
        location: 'Coastline Trip · Archive',
        image: MOMENT_IMAGES.scenic,
        en: 'Sunlit coastal cliffs and calm turquoise water from last month’s trip.',
        zh: '上个月海边旅行拍的悬崖海景，天气好到像一幅油画。',
      },
    ],
    featured: false,
  },
  {
    id: 'p10',
    firstName: 'Chloe',
    name: 'Chloe',
    age: 39,
    job: 'Wellness Coach',
    jobZh: '健康生活顾问',
    state: 'Texas',
    city: 'Austin',
    coordinates: '30.2672° N · 97.7431° W',
    tags: ['Home Cooking', 'Travel Flights', 'Afternoon Tea', 'Wardrobe', 'Long Talks'],
    tagsZh: ['健康做饭', '飞行旅行', '午后茶点', '服饰穿搭', '深度长谈'],
    img: PORTRAITS.p10,
    atelierTone: 'from-[#ECE6DC] to-[#D9D0C2]',
    gallery: [PORTRAITS.p10, PORTRAITS.p10b],
    about:
      'Guides clients on balanced living, loves cooking fresh healthy seafood at home, flying to scenic destinations, and relaxed afternoon tea.',
    aboutZh: '帮助客户打造精致平衡的生活方式，喜欢在家研究健康美味料理、乘早班机外出旅游以及优雅下午茶。',
    greeting: "Hello. I'm here for warm, relaxed conversations, good food, and thoughtful travel.",
    greetingZh: '你好，期待温暖轻松的交谈、美食分享与优雅的旅行计划。',
    comments: [
      {
        id: 'c17',
        who: 'Willow',
        en: 'Balanced, calm energy with zero pressure. Afternoon tea with her was refreshing.',
        zh: '沉静温和，毫无压力，午后茶叙非常惬意。',
      },
    ],
    moments: [
      {
        id: 'm17',
        days: 2,
        location: 'Lake Austin · Texas',
        image: MOMENT_IMAGES.cooking,
        en: 'Preparing pan-seared salmon with crisp asparagus and olive oil in my sunlit kitchen.',
        zh: '午餐自己在家做了嫩煎三文鱼配烤芦笋，营养又美味。',
      },
      {
        id: 'm17b',
        days: 5,
        location: 'Austin Executive Terminal',
        image: MOMENT_IMAGES.flight,
        en: 'Boarding an early flight with soft sunlight over the clouds — off to a weekend escape.',
        zh: '早班机靠窗起飞去旅行，窗外云层透着金色阳光，每次出发都很期待。',
      },
      {
        id: 'm17c',
        days: 9,
        location: 'South Congress · Austin',
        image: PORTRAITS.p10b,
        en: 'Quiet afternoon stroll and coffee in town.',
        zh: '午后在市区散步喝咖啡的日常留影。',
      },
    ],
    featured: false,
  },
  {
    id: 'p11',
    firstName: 'Audrey',
    name: 'Audrey',
    age: 43,
    job: 'Private Event Planner',
    jobZh: '私人活动策划',
    state: 'Tennessee',
    city: 'Nashville',
    coordinates: '36.1627° N · 86.7816° W',
    tags: ['Fine Dining', 'Wardrobe & Heels', 'Afternoon Tea', 'Boutique Shopping', 'Pets'],
    tagsZh: ['精致美食', '服饰高跟鞋', '下午茶', '逛街购物', '宠物'],
    img: PORTRAITS.p11,
    atelierTone: 'from-[#EAE3DC] to-[#D5C9BC]',
    gallery: [PORTRAITS.p11, PORTRAITS.p6c, PORTRAITS.p2c],
    about:
      'Curates intimate private dinners and boutique gatherings, loves fine wine dining, classic heels & coat styling, and shopping trips.',
    aboutZh: '策划私密晚宴与精致沙龙聚会，热爱品味红酒美食、优雅服饰高跟穿搭，以及和投缘的人逛街喝下午茶。',
    greeting: 'Nice to meet you. I enjoy arranging intimate dinners, boutique shopping, and easy nights out.',
    greetingZh: '很高兴认识你。我喜欢安排精致美食晚宴、逛街与轻松惬意的夜游。',
    comments: [
      {
        id: 'c18',
        who: 'Daisy',
        en: 'Her eye for table styling, cuisine, and music is unmatched. Memorable evening.',
        zh: '她对餐桌布置、美食与氛围的把控无可挑剔，度过了非常难忘的夜晚。',
      },
    ],
    moments: [
      {
        id: 'm18',
        days: 1,
        location: '12 South · Nashville',
        image: MOMENT_IMAGES.dining,
        en: 'Private dinner table styling with candlelight, handmade pasta, and vintage wine.',
        zh: '昨晚布置的私密晚宴餐桌，烛光、红酒与美味佳肴缺一不可。',
      },
      {
        id: 'm18b',
        days: 4,
        location: 'Green Hills · Nashville',
        image: MOMENT_IMAGES.shopping,
        en: 'Browsing new-season silk shirts and wool tailoring before tonight’s gathering.',
        zh: '活动前去精品店逛街挑选真丝礼服与配饰，优雅的仪式感。',
      },
      {
        id: 'm18c',
        days: 7,
        location: 'Belle Meade · Nashville',
        image: MOMENT_IMAGES.heels,
        en: 'Stepping out in dark sheer stockings and classic leather heels on a crisp evening.',
        zh: '换上黑丝高跟与风衣出门赴约，精致永远是给自己的最好礼物。',
      },
    ],
    featured: false,
  },
];

export const US_STATES = [
  'California',
  'Colorado',
  'Florida',
  'Illinois',
  'Massachusetts',
  'New York',
  'Oregon',
  'Tennessee',
  'Texas',
];

export const FILTER_INTERESTS = [
  { key: 'Fine Dining', en: 'Fine Dining', zh: '精致美食' },
  { key: 'Afternoon Tea', en: 'Afternoon Tea', zh: '庭院下午茶' },
  { key: 'Travel', en: 'Scenic Travel', zh: '旅游风景' },
  { key: 'Pets', en: 'Cats & Dogs', zh: '小猫小狗' },
  { key: 'Shopping', en: 'Fashion & Shopping', zh: '服装购物' },
  { key: 'Cooking', en: 'Home Cooking', zh: '居家做饭' },
  { key: 'Heels', en: 'Heels & Styling', zh: '丝袜高跟穿搭' },
  { key: 'Art', en: 'Art & Galleries', zh: '艺术画廊' },
];

export const TRAVEL_ORIGINS = [
  'New York',
  'Chicago',
  'Los Angeles',
  'Miami',
  'Boston',
  'Austin',
  'San Francisco',
  'Nashville',
];

const STUDIO_IMAGES = {
  flightEconomy: '/assets/travel/flight_economy.jpg',
  flightBusiness: '/assets/travel/flight_business.jpg',
  hotelBoutique: '/assets/travel/hotel_boutique.jpg',
  hotelLandmark: '/assets/travel/hotel_landmark.jpg',
  diningTasting: '/assets/travel/dining_tasting.jpg',
  diningTea: '/assets/travel/dining_tea.jpg',
  sightGallery: '/assets/travel/sight_gallery.jpg',
  sightWaterfront: '/assets/travel/sight_waterfront.jpg',
  giftCandle: '/assets/travel/gift_candle.jpg',
  giftBouquet: '/assets/travel/gift_bouquet.jpg',
  giftTea: '/assets/travel/gift_tea.jpg',
  giftScarf: '/assets/travel/gift_scarf.jpg',
  outfitShirt: '/assets/travel/outfit_shirt.jpg',
  outfitKnit: '/assets/travel/outfit_knit.jpg',
  outfitDress: '/assets/travel/outfit_dress.jpg',
  outfitLoafers: '/assets/travel/outfit_loafers.jpg',
};

export interface TravelCatalogItem {
  id: string;
  category: 'flight' | 'hotel' | 'restaurant' | 'sight' | 'gift' | 'outfit';
  en: string;
  zh: string;
  descEn: string;
  descZh: string;
  price: number;
  priceHint: string;
  kw: string;
  image: string;
  officialBrand?: string;
  photoQuery?: string;
  icon:
    | 'flight'
    | 'hotel'
    | 'restaurant'
    | 'sight'
    | 'candle'
    | 'bouquet'
    | 'tea'
    | 'scarf'
    | 'shirt'
    | 'knit'
    | 'dress'
    | 'shoes';
}

export const TRAVEL_FLIGHTS: TravelCatalogItem[] = [
  {
    id: 'fl1',
    category: 'flight',
    officialBrand: 'United Airlines',
    en: 'United Airlines · Economy Plus Round-Trip',
    zh: '美联航 United · 优选经济舱直飞往返',
    descEn: 'Extra-legroom morning nonstop with priority boarding & carry-on',
    descZh: '早班直飞加宽腿部空间，含随身行李与优先登机',
    price: 420,
    priceHint: '$420',
    kw: 'United Airlines Economy Plus',
    image: STUDIO_IMAGES.flightEconomy,
    icon: 'flight',
  },
  {
    id: 'fl2',
    category: 'flight',
    officialBrand: 'Delta Air Lines',
    en: 'Delta One · Business Suite Round-Trip',
    zh: '达美航空 Delta One · 商务舱套间往返',
    descEn: 'Sky Club lounge access, lie-flat suite & priority concierge baggage',
    descZh: '含 Sky Club 贵宾厅、全平躺商务套间与优先行李礼遇',
    price: 980,
    priceHint: '$980',
    kw: 'Delta One Business Class Suite',
    image: STUDIO_IMAGES.flightBusiness,
    icon: 'flight',
  },
];

export const CITY_OFFICIAL_HOTELS: Record<string, TravelCatalogItem[]> = {
  Chicago: [
    {
      id: 'ht-chi-1',
      category: 'hotel',
      officialBrand: 'The Peninsula Chicago',
      photoQuery: 'The Peninsula Chicago',
      en: 'The Peninsula Chicago (2 Nights)',
      zh: '芝加哥半岛酒店 The Peninsula Chicago（2晚）',
      descEn: 'Michigan Avenue Grand Deluxe Suite with breakfast for two & spa access',
      descZh: '密歇根大道尊享大床套房，含双人精品早餐与半岛水疗礼遇',
      price: 1120,
      priceHint: '$1,120',
      kw: 'The Peninsula Chicago',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
    {
      id: 'ht-chi-2',
      category: 'hotel',
      officialBrand: 'The Langham, Chicago',
      photoQuery: 'AMA Plaza Chicago',
      en: 'The Langham, Chicago (2 Nights)',
      zh: '芝加哥朗廷酒店 The Langham（2晚）',
      descEn: 'River-view Mies van der Rohe landmark room with Chuan Spa & lounge',
      descZh: '芝加哥河景密斯地标客房，含朗廷会双人早餐与川水疗体验',
      price: 780,
      priceHint: '$780',
      kw: 'The Langham Chicago',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
  ],
  'Santa Monica': [
    {
      id: 'ht-sm-1',
      category: 'hotel',
      officialBrand: 'Shutters on the Beach',
      photoQuery: 'Shutters on the Beach Santa Monica',
      en: 'Shutters on the Beach (2 Nights)',
      zh: '圣莫尼卡海滩百叶窗酒店 Shutters（2晚）',
      descEn: 'Oceanfront terrace king room right on Santa Monica Beach with breakfast',
      descZh: '圣莫尼卡一线海景露台大床房，推窗见太平洋含双人海岸早餐',
      price: 920,
      priceHint: '$920',
      kw: 'Shutters on the Beach Santa Monica',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
    {
      id: 'ht-sm-2',
      category: 'hotel',
      officialBrand: 'Hotel Casa Del Mar',
      photoQuery: 'Hotel Casa Del Mar Santa Monica',
      en: 'Hotel Casa Del Mar (2 Nights)',
      zh: '卡萨德尔马海景酒店 Casa Del Mar（2晚）',
      descEn: 'Historic Mediterranean-revival oceanfront suite with sunset terrace lounge',
      descZh: '地中海复兴风格海滨历史地标套房，含海景露台酒廊礼遇',
      price: 1060,
      priceHint: '$1,060',
      kw: 'Hotel Casa Del Mar Santa Monica',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
  ],
  Boston: [
    {
      id: 'ht-bos-1',
      category: 'hotel',
      officialBrand: 'The Newbury Boston',
      photoQuery: 'The Newbury Boston',
      en: 'The Newbury Boston (2 Nights)',
      zh: '波士顿纽伯里酒店 The Newbury（2晚）',
      descEn: 'Public Garden view suite on Newbury Street with rooftop Contessa access',
      descZh: '纽伯里街公共花园景观套房，含 Contessa 顶层景观早餐',
      price: 760,
      priceHint: '$760',
      kw: 'The Newbury Boston',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
    {
      id: 'ht-bos-2',
      category: 'hotel',
      officialBrand: 'Four Seasons Hotel One Dalton Street',
      photoQuery: 'Four Seasons Hotel One Dalton Street Boston',
      en: 'Four Seasons Hotel One Dalton (2 Nights)',
      zh: '波士顿达尔顿街四季酒店 Four Seasons（2晚）',
      descEn: 'Back Bay panoramic skyline suite with 7th-floor wellness pool & spa',
      descZh: '后湾区全景高空套房，含七层恒温泳池与四季礼宾延迟退房',
      price: 1160,
      priceHint: '$1,160',
      kw: 'Four Seasons Hotel One Dalton Street Boston',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
  ],
  'New York': [
    {
      id: 'ht-nyc-1',
      category: 'hotel',
      officialBrand: 'The Plaza Hotel',
      photoQuery: 'Plaza Hotel New York',
      en: 'The Plaza Hotel New York (2 Nights)',
      zh: '纽约广场酒店 The Plaza（2晚）',
      descEn: 'Fifth Avenue & Central Park landmark suite with Palm Court breakfast',
      descZh: '第五大道中央公园百年传奇套房，含棕榈厅双人经典早餐',
      price: 1280,
      priceHint: '$1,280',
      kw: 'The Plaza Hotel New York',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
    {
      id: 'ht-nyc-2',
      category: 'hotel',
      officialBrand: 'The Carlyle, A Rosewood Hotel',
      photoQuery: 'Carlyle Hotel New York',
      en: 'The Carlyle, A Rosewood Hotel (2 Nights)',
      zh: '纽约瑰丽凯雷酒店 The Carlyle（2晚）',
      descEn: 'Upper East Side art-deco residence suite near Bemelmans Bar',
      descZh: '上东区装饰艺术私邸套房，步行即达 Bemelmans 爵士酒廊',
      price: 980,
      priceHint: '$980',
      kw: 'The Carlyle Rosewood Hotel New York',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
  ],
  Brooklyn: [
    {
      id: 'ht-bk-1',
      category: 'hotel',
      officialBrand: '1 Hotel Brooklyn Bridge',
      photoQuery: '1 Hotel Brooklyn Bridge',
      en: '1 Hotel Brooklyn Bridge (2 Nights)',
      zh: '布鲁克林大桥1号酒店 1 Hotel（2晚）',
      descEn: 'DUMBO waterfront biophilic king suite overlooking Lower Manhattan',
      descZh: 'DUMBO 滨水生态美学大床房，直面曼哈顿下城与布鲁克林大桥',
      price: 720,
      priceHint: '$720',
      kw: '1 Hotel Brooklyn Bridge',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
    {
      id: 'ht-bk-2',
      category: 'hotel',
      officialBrand: 'The William Vale',
      photoQuery: 'The William Vale Brooklyn',
      en: 'The William Vale Williamsburg (2 Nights)',
      zh: '威廉斯堡威廉韦尔酒店 The William Vale（2晚）',
      descEn: 'Private balcony skyline suite with Westlight 22nd-floor rooftop bar',
      descZh: '私人阳台曼哈顿天际线套房，含 22 层 Westlight 露台酒廊优先位',
      price: 840,
      priceHint: '$840',
      kw: 'The William Vale Brooklyn',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
  ],
  Miami: [
    {
      id: 'ht-mia-1',
      category: 'hotel',
      officialBrand: 'Faena Hotel Miami Beach',
      photoQuery: 'Faena Hotel Miami Beach',
      en: 'Faena Hotel Miami Beach (2 Nights)',
      zh: '迈阿密法埃纳奢华酒店 Faena（2晚）',
      descEn: 'Oceanfront Baz Luhrmann-designed suite with private beach cabanas',
      descZh: '一线海景艺术设计套房，含专属海滩凉亭与 Tierra Santa 水疗',
      price: 1180,
      priceHint: '$1,180',
      kw: 'Faena Hotel Miami Beach',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
    {
      id: 'ht-mia-2',
      category: 'hotel',
      officialBrand: '1 Hotel South Beach',
      photoQuery: '1 Hotel South Beach Miami',
      en: '1 Hotel South Beach (2 Nights)',
      zh: '迈阿密南海滩1号酒店 1 Hotel（2晚）',
      descEn: '600ft private white-sand beachfront sanctuary with rooftop infinity pool',
      descZh: '独享 600 英尺私属白沙滩，含顶层无边海景泳池与有机早餐',
      price: 860,
      priceHint: '$860',
      kw: '1 Hotel South Beach Miami',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
  ],
  Aspen: [
    {
      id: 'ht-asp-1',
      category: 'hotel',
      officialBrand: 'The Little Nell',
      photoQuery: 'The Little Nell Aspen',
      en: 'The Little Nell Aspen (2 Nights)',
      zh: '阿斯本小内尔酒店 The Little Nell（2晚）',
      descEn: 'Five-star ski-in/ski-out mountain suite with fireplace & wine cellar',
      descZh: '阿斯本山脚五星滑进滑出壁炉套房，含双人早餐与酒窖品鉴',
      price: 1320,
      priceHint: '$1,320',
      kw: 'The Little Nell Aspen',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
    {
      id: 'ht-asp-2',
      category: 'hotel',
      officialBrand: 'Hotel Jerome, Auberge Resorts',
      photoQuery: 'Hotel Jerome Aspen',
      en: 'Hotel Jerome, Auberge Resorts (2 Nights)',
      zh: '阿斯本杰罗姆酒店 Hotel Jerome（2晚）',
      descEn: 'Historic Main Street luxury lodge suite with alpine courtyard spa',
      descZh: '主街百年奢华山居套房，含高山庭院温泉与礼宾专车接驳',
      price: 980,
      priceHint: '$980',
      kw: 'Hotel Jerome Aspen',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
  ],
  'Los Angeles': [
    {
      id: 'ht-la-1',
      category: 'hotel',
      officialBrand: 'The Beverly Hills Hotel',
      photoQuery: 'The Beverly Hills Hotel',
      en: 'The Beverly Hills Hotel (2 Nights)',
      zh: '比佛利山庄酒店 Beverly Hills Hotel（2晚）',
      descEn: 'Sunset Boulevard garden bungalow suite with Polo Lounge breakfast',
      descZh: '日落大道经典花园别墅套房，含 Polo Lounge 双人早午餐礼遇',
      price: 1240,
      priceHint: '$1,240',
      kw: 'The Beverly Hills Hotel',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
    {
      id: 'ht-la-2',
      category: 'hotel',
      officialBrand: 'Hotel Bel-Air',
      photoQuery: 'Hotel Bel-Air Los Angeles',
      en: 'Hotel Bel-Air, Dorchester Collection (2 Nights)',
      zh: '洛杉矶贝莱尔酒店 Hotel Bel-Air（2晚）',
      descEn: 'Secluded 12-acre canyon garden suite with private fireplace patio',
      descZh: '12 英亩隐逸峡谷花园套房，配私人壁炉庭院与天鹅湖景观',
      price: 1080,
      priceHint: '$1,080',
      kw: 'Hotel Bel-Air Los Angeles',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
  ],
  Portland: [
    {
      id: 'ht-pdx-1',
      category: 'hotel',
      officialBrand: 'The Ritz-Carlton, Portland',
      photoQuery: 'The Ritz-Carlton Portland',
      en: 'The Ritz-Carlton, Portland (2 Nights)',
      zh: '波特兰丽思卡尔顿酒店 Ritz-Carlton（2晚）',
      descEn: 'Cascade Mountain skyline view suite with Bellpine culinary breakfast',
      descZh: '喀斯喀特山景高空奢华套房，含 20 层全景无边泳池与双人早餐',
      price: 820,
      priceHint: '$820',
      kw: 'The Ritz-Carlton Portland',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
    {
      id: 'ht-pdx-2',
      category: 'hotel',
      officialBrand: 'The Nines, a Luxury Collection Hotel',
      photoQuery: 'The Nines Portland',
      en: 'The Nines, Luxury Collection (2 Nights)',
      zh: '波特兰九号豪华精选酒店 The Nines（2晚）',
      descEn: 'Pioneer Square atrium design suite with Departure rooftop lounge',
      descZh: '先锋广场历史建筑艺术套房，含顶层露台景观酒廊礼遇',
      price: 620,
      priceHint: '$620',
      kw: 'The Nines Portland',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
  ],
  Austin: [
    {
      id: 'ht-aus-1',
      category: 'hotel',
      officialBrand: 'Four Seasons Hotel Austin',
      photoQuery: 'Four Seasons Hotel Austin',
      en: 'Four Seasons Hotel Austin (2 Nights)',
      zh: '奥斯汀四季酒店 Four Seasons（2晚）',
      descEn: 'Lady Bird Lake waterfront king suite with lawn terrace & Ciclo dining',
      descZh: '伯德夫人湖畔水景大床套房，含湖景草坪露台与双人早餐',
      price: 880,
      priceHint: '$880',
      kw: 'Four Seasons Hotel Austin',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
    {
      id: 'ht-aus-2',
      category: 'hotel',
      officialBrand: 'Commodore Perry Estate',
      photoQuery: 'Commodore Perry Estate Austin',
      en: 'Commodore Perry Estate, Auberge (2 Nights)',
      zh: '奥斯汀佩里庄园酒店 Auberge（2晚）',
      descEn: 'Italianate urban estate suite with 10-acre gardens & Lutie’s dining',
      descZh: '意式古典私密庄园套房，坐拥 10 英亩花园与复古泳池',
      price: 760,
      priceHint: '$760',
      kw: 'Commodore Perry Estate Austin',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
  ],
  Nashville: [
    {
      id: 'ht-bna-1',
      category: 'hotel',
      officialBrand: 'The Hermitage Hotel',
      photoQuery: 'The Hermitage Hotel Nashville',
      en: 'The Hermitage Hotel Nashville (2 Nights)',
      zh: '纳什维尔冬宫酒店 The Hermitage（2晚）',
      descEn: 'Beaux-Arts Five-Diamond landmark suite with Jean-Georges Drusie & Darr',
      descZh: '纳什维尔百年五钻历史地标套房，含名厨早午餐与礼宾专车',
      price: 740,
      priceHint: '$740',
      kw: 'The Hermitage Hotel Nashville',
      image: STUDIO_IMAGES.hotelBoutique,
      icon: 'hotel',
    },
    {
      id: 'ht-bna-2',
      category: 'hotel',
      officialBrand: 'Four Seasons Hotel Nashville',
      photoQuery: 'Four Seasons Hotel Nashville',
      en: 'Four Seasons Hotel Nashville (2 Nights)',
      zh: '纳什维尔四季酒店 Four Seasons（2晚）',
      descEn: 'Cumberland River high-floor suite with rooftop infinity pool & Mimo',
      descZh: '坎伯兰河全景高层套房，含屋顶无边际泳池与意式精品早餐',
      price: 890,
      priceHint: '$890',
      kw: 'Four Seasons Hotel Nashville',
      image: STUDIO_IMAGES.hotelLandmark,
      icon: 'hotel',
    },
  ],
};

export const TRAVEL_HOTELS: TravelCatalogItem[] = CITY_OFFICIAL_HOTELS.Chicago;

export function getHotelsForCity(city: string): TravelCatalogItem[] {
  return CITY_OFFICIAL_HOTELS[city] ?? TRAVEL_HOTELS;
}

export const CITY_OFFICIAL_RESTAURANTS: Record<string, TravelCatalogItem[]> = {
  Chicago: [
    {
      id: 'rs-chi-1',
      category: 'restaurant',
      officialBrand: 'Boka Restaurant',
      photoQuery: 'Alinea restaurant Chicago',
      en: 'Boka · Michelin Tasting Dinner for Two',
      zh: 'Boka 芝加哥米其林一星 · 双人主厨品鉴晚餐',
      descEn: 'Lincoln Park seasonal five-course chef menu with sommelier wine pairing',
      descZh: '林肯公园米其林主厨五道式当季菜单，含窗边保留席与餐酒搭配',
      price: 280,
      priceHint: '$280',
      kw: 'Boka Michelin restaurant Chicago',
      image: STUDIO_IMAGES.diningTasting,
      icon: 'restaurant',
    },
    {
      id: 'rs-chi-2',
      category: 'restaurant',
      officialBrand: 'The Lobby at The Peninsula',
      photoQuery: 'The Peninsula Chicago',
      en: 'The Peninsula Lobby · Traditional Afternoon Tea',
      zh: '芝加哥半岛大堂茶座 · 双人高雅下午茶',
      descEn: 'Tiered artisanal pastries, champagne pour & live string quartet terrace',
      descZh: '三层手作甜咸茶点配香槟与精选茗茶，现场弦乐雅座',
      price: 145,
      priceHint: '$145',
      kw: 'Peninsula Chicago Afternoon Tea',
      image: STUDIO_IMAGES.diningTea,
      icon: 'restaurant',
    },
  ],
  'Santa Monica': [
    {
      id: 'rs-sm-1',
      category: 'restaurant',
      officialBrand: 'Mélisse',
      photoQuery: 'Santa Monica fine dining',
      en: 'Mélisse · Two-Michelin-Star Tasting Dinner',
      zh: 'Mélisse 圣莫尼卡米其林二星 · 双人主厨晚宴',
      descEn: 'Intimate coastal French-California tasting menu with curated vintage wines',
      descZh: '圣莫尼卡私密米其林二星主厨菜单，加州海岸法餐配侍酒师甄选',
      price: 340,
      priceHint: '$340',
      kw: 'Melisse restaurant Santa Monica',
      image: STUDIO_IMAGES.diningTasting,
      icon: 'restaurant',
    },
    {
      id: 'rs-sm-2',
      category: 'restaurant',
      officialBrand: '1 Pico at Shutters',
      photoQuery: 'Shutters on the Beach Santa Monica',
      en: '1 Pico at Shutters · Oceanview Terrace Tea',
      zh: 'Shutters 1 Pico · 太平洋海景露台下午茶',
      descEn: 'Pacific sunset terrace seating with coastal pastries & single-origin coffee',
      descZh: '直面圣莫尼卡海滩日落露台席位，手作甜点配单品手冲咖啡',
      price: 125,
      priceHint: '$125',
      kw: '1 Pico Shutters on the Beach Santa Monica',
      image: STUDIO_IMAGES.diningTea,
      icon: 'restaurant',
    },
  ],
  'New York': [
    {
      id: 'rs-nyc-1',
      category: 'restaurant',
      officialBrand: 'Le Bernardin',
      photoQuery: 'Le Bernardin New York',
      en: 'Le Bernardin · Three-Michelin-Star Dinner',
      zh: 'Le Bernardin 纽约米其林三星 · 双人海鲜晚宴',
      descEn: 'Eric Ripert’s iconic Midtown French seafood tasting menu for two',
      descZh: '曼哈顿中城传奇米其林三星法式海鲜品鉴菜单，含礼宾留座',
      price: 390,
      priceHint: '$390',
      kw: 'Le Bernardin New York',
      image: STUDIO_IMAGES.diningTasting,
      icon: 'restaurant',
    },
    {
      id: 'rs-nyc-2',
      category: 'restaurant',
      officialBrand: 'The Palm Court at The Plaza',
      photoQuery: 'Palm Court Plaza Hotel New York',
      en: 'The Palm Court at The Plaza · Afternoon Tea',
      zh: '纽约广场酒店棕榈厅 · 经典双人下午茶',
      descEn: 'Stained-glass atrium seating with signature scones, caviar & fine teas',
      descZh: '百年彩绘玻璃穹顶下享用经典英式司康、鱼子酱茶点与香槟',
      price: 180,
      priceHint: '$180',
      kw: 'The Palm Court Plaza Hotel New York',
      image: STUDIO_IMAGES.diningTea,
      icon: 'restaurant',
    },
  ],
};

export const TRAVEL_RESTAURANTS: TravelCatalogItem[] = CITY_OFFICIAL_RESTAURANTS.Chicago;

export function getRestaurantsForCity(city: string): TravelCatalogItem[] {
  if (CITY_OFFICIAL_RESTAURANTS[city]) {
    return CITY_OFFICIAL_RESTAURANTS[city];
  }
  return [
    {
      id: `rs-${city.toLowerCase().replace(/[^a-z0-9]/g, '')}-1`,
      category: 'restaurant',
      officialBrand: `${city} Chef's Table`,
      en: `${city} Signature Tasting Room · Dinner for Two`,
      zh: `${city} 主厨星级品鉴餐厅 · 双人晚宴`,
      descEn: `Five-course seasonal menu in ${city} with window table & wine pairing`,
      descZh: `${city} 核心街区五道式当季主厨菜单，含窗边保留席与餐酒搭配`,
      price: 260,
      priceHint: '$260',
      kw: `${city} Michelin fine dining restaurant`,
      image: STUDIO_IMAGES.diningTasting,
      icon: 'restaurant',
    },
    {
      id: `rs-${city.toLowerCase().replace(/[^a-z0-9]/g, '')}-2`,
      category: 'restaurant',
      officialBrand: `${city} Grand Terrace`,
      en: `${city} Grand Hotel Lobby · Terrace Afternoon Tea`,
      zh: `${city} 五星酒店大堂茶座 · 露台双人下午茶`,
      descEn: 'Artisanal patisserie stand, single-origin pour-over & courtyard seating',
      descZh: '三层手作法式甜点配单品手冲咖啡，安静庭院景观位',
      price: 120,
      priceHint: '$120',
      kw: `${city} luxury afternoon tea`,
      image: STUDIO_IMAGES.diningTea,
      icon: 'restaurant',
    },
  ];
}

export const TRAVEL_SIGHTS: TravelCatalogItem[] = [
  {
    id: 'sg1',
    category: 'sight',
    officialBrand: 'Art Institute / Private Gallery',
    en: 'Private Museum & Gallery VIP Pass for Two',
    zh: '地标艺术馆 · 双人 VIP 免排队特展通票',
    descEn: 'Skip-the-line cultural entry with curated private docent exhibition guide',
    descZh: '免排队双人特展入场与精选私人艺术导览路线',
    price: 140,
    priceHint: '$140',
    kw: 'Art Institute Museum VIP pass',
    image: STUDIO_IMAGES.sightGallery,
    icon: 'sight',
  },
  {
    id: 'sg2',
    category: 'sight',
    officialBrand: 'Waterfront Sunset Lounge',
    en: 'Sunset Waterfront Private Lounge Experience',
    zh: '日落滨水观景台 · 双人私密休闲包席',
    descEn: 'Reserved golden-hour overlook seating with sparkling refreshments',
    descZh: '黄金日落观景席位预约，含精致气泡饮与时令果盘',
    price: 190,
    priceHint: '$190',
    kw: 'sunset waterfront private lounge',
    image: STUDIO_IMAGES.sightWaterfront,
    icon: 'sight',
  },
];

export const TRAVEL_GIFTS: TravelCatalogItem[] = [
  {
    id: 'g1',
    category: 'gift',
    officialBrand: 'Diptyque Paris',
    en: 'Diptyque · Figuier & Cedar Scented Candle Set',
    zh: 'Diptyque 蒂普提克 · 无花果雪松香氛蜡烛礼盒',
    descEn: 'Signature Parisian botanical wax poured into collectible ceramic vessel',
    descZh: '巴黎经典无花果与雪松香调，极简手作陶罐礼盒附丝带包装',
    price: 88,
    priceHint: '$88',
    kw: 'Diptyque Figuier candle gift set',
    image: STUDIO_IMAGES.giftCandle,
    icon: 'candle',
  },
  {
    id: 'g2',
    category: 'gift',
    officialBrand: 'Maison Rose Florist',
    en: 'Maison Rose · Champagne Rose Hand-Tied Bouquet',
    zh: 'Maison Rose 精品花店 · 当季香槟玫瑰手绑花束',
    descEn: 'Ecuadorian champagne roses, white ranunculus & cream linen wrap',
    descZh: '进口香槟玫瑰配白洋牡丹与尤加利叶，奶油亚麻缎带包装',
    price: 118,
    priceHint: '$118',
    kw: 'Maison Rose champagne flower bouquet',
    image: STUDIO_IMAGES.giftBouquet,
    icon: 'bouquet',
  },
  {
    id: 'g3',
    category: 'gift',
    officialBrand: 'TWG Tea',
    en: 'TWG Tea · High-Mountain Oolong Brass Tin',
    zh: 'TWG Tea · 单产区高山乌龙黄铜密封茶罐',
    descEn: 'Whole-leaf Taiwanese reserve oolong presented in brushed brass caddy',
    descZh: '精选台湾高山原叶乌龙，拉丝黄铜礼盒密封茶罐配瓷杯礼遇',
    price: 68,
    priceHint: '$68',
    kw: 'TWG Tea oolong brass gift tin',
    image: STUDIO_IMAGES.giftTea,
    icon: 'tea',
  },
  {
    id: 'g4',
    category: 'gift',
    officialBrand: 'Loro Piana',
    en: 'Loro Piana · Mulberry Silk Jacquard Scarf',
    zh: 'Loro Piana 诺悠翩雅 · 桑蚕丝提花旅行围巾',
    descEn: 'Featherlight champagne-sand Italian silk jacquard in linen presentation box',
    descZh: '意大利轻盈暖沙色提花桑蚕丝，原装亚麻礼盒适合航旅与晚宴',
    price: 260,
    priceHint: '$260',
    kw: 'Loro Piana mulberry silk scarf',
    image: STUDIO_IMAGES.giftScarf,
    icon: 'scarf',
  },
];

export const TRAVEL_FLOWERS: Array<TravelCatalogItem & { shopEn: string; shopZh: string }> = [
  {
    id: 'fw1',
    category: 'gift',
    shopEn: 'Maison Rose Florist Studio',
    shopZh: 'Maison Rose 精品花店',
    en: 'Champagne Ecuadorian Rose Bouquet (19 Stems)',
    zh: '厄瓜多尔香槟玫瑰礼束（19枝）',
    descEn: 'Long-stem blush & champagne roses wrapped in cream linen with handwritten card',
    descZh: '精选进口香槟与粉荔枝玫瑰，手工奶油亚麻包装附手写贺卡',
    price: 138,
    priceHint: '$138',
    kw: 'champagne rose bouquet florist delivery',
    image: STUDIO_IMAGES.giftBouquet,
    icon: 'bouquet',
  },
  {
    id: 'fw2',
    category: 'gift',
    shopEn: 'Atelier Fleur Botanical Shop',
    shopZh: 'Atelier Fleur 法式花房',
    en: 'White Ranunculus & Eucalyptus Hand-Tied',
    zh: '法式白洋牡丹配尤加利手绑花束',
    descEn: 'Airy garden ranunculus, white peonies & silver eucalyptus with silk ribbon',
    descZh: '当季白洋牡丹搭配银叶尤加利，清雅高级质感丝带包装',
    price: 108,
    priceHint: '$108',
    kw: 'white ranunculus peony bouquet florist',
    image: STUDIO_IMAGES.giftBouquet,
    icon: 'bouquet',
  },
  {
    id: 'fw3',
    category: 'gift',
    shopEn: 'Botanica Bloom Gallery',
    shopZh: 'Botanica 城市鲜花馆',
    en: 'Pink Peony & Garden Tulip Hatbox',
    zh: '粉白芍药与郁金香圆形礼盒',
    descEn: 'Signature velvet round hatbox arranged fresh daily with same-day courier',
    descZh: '高定丝绒圆形鲜花礼盒，花艺师当日现做专人同城直达',
    price: 165,
    priceHint: '$165',
    kw: 'luxury peony tulip flower box delivery',
    image: STUDIO_IMAGES.giftBouquet,
    icon: 'bouquet',
  },
  {
    id: 'fw4',
    category: 'gift',
    shopEn: 'Linen & Orchid Florist',
    shopZh: 'Linen & Orchid 蝴蝶兰花店',
    en: 'Phalaenopsis White Orchid Ceramic Planter',
    zh: '高端白蝴蝶兰手工陶盆花礼',
    descEn: 'Double-stem cascading white orchids in matte stoneware for home or suite',
    descZh: '双支瀑布白蝴蝶兰配极简哑光陶盆，雅致持久适合居家陈设',
    price: 148,
    priceHint: '$148',
    kw: 'white orchid luxury florist arrangement',
    image: STUDIO_IMAGES.giftBouquet,
    icon: 'bouquet',
  },
];

export const TRAVEL_OUTFITS: TravelCatalogItem[] = [
  {
    id: 'o1',
    category: 'outfit',
    officialBrand: 'Loro Piana',
    en: 'Loro Piana · André Belgian Linen Shirt',
    zh: 'Loro Piana · 比利时亚麻剪裁旅行衬衫',
    descEn: 'Breathable oatmeal Belgian flax with relaxed tailored collar & clean drape',
    descZh: '比利时透气燕麦色亚麻，立体剪裁抗皱垂坠适合全天行程',
    price: 220,
    priceHint: '$220',
    kw: 'Loro Piana Andre linen shirt',
    image: STUDIO_IMAGES.outfitShirt,
    icon: 'shirt',
  },
  {
    id: 'o2',
    category: 'outfit',
    officialBrand: 'Brunello Cucinelli',
    en: 'Brunello Cucinelli · Fine Merino Evening Knit',
    zh: 'Brunello Cucinelli · 精纺美利奴晚间针织衫',
    descEn: 'Featherlight Italian merino knitwear crafted for breezy terrace evenings',
    descZh: '意大利精纺轻薄美利奴羊毛，适配海滨与露台微凉晚风',
    price: 295,
    priceHint: '$295',
    kw: 'Brunello Cucinelli merino knit',
    image: STUDIO_IMAGES.outfitKnit,
    icon: 'knit',
  },
  {
    id: 'o3',
    category: 'outfit',
    officialBrand: 'Max Mara',
    en: 'Max Mara · Champagne Bias-Cut Silk Midi Dress',
    zh: 'Max Mara · 沙色斜裁真丝中长裙',
    descEn: 'Fluid champagne mulberry silk midi transitioning effortlessly day to dinner',
    descZh: '香槟暖沙色斜裁桑蚕丝，从午后漫步优雅切换星级晚宴',
    price: 360,
    priceHint: '$360',
    kw: 'Max Mara champagne silk midi dress',
    image: STUDIO_IMAGES.outfitDress,
    icon: 'dress',
  },
  {
    id: 'o4',
    category: 'outfit',
    officialBrand: "Tod's",
    en: "Tod's · Gommino Soft Suede City Loafers",
    zh: "Tod's 托德斯 · 意大利软麂皮城市乐福鞋",
    descEn: 'Hand-stitched warm taupe Italian suede with cushioned pebble walking sole',
    descZh: '手工缝制暖灰褐色意大利软麂皮，缓震豆豆鞋底专为漫步打造',
    price: 280,
    priceHint: '$280',
    kw: "Tod's suede city loafers",
    image: STUDIO_IMAGES.outfitLoafers,
    icon: 'shoes',
  },
];

const BAD_WORDS = [
  'stupid',
  'idiot',
  'moron',
  'dumb',
  'hate you',
  'shut up',
  'freak',
  'slut',
  'whore',
  'bitch',
  'cunt',
  'asshole',
  'bastard',
  'fuck',
  'shit',
  '不要脸',
  '傻逼',
  '滚',
  '白痴',
  '废物',
  '贱',
  '去死',
  '弱智',
  '畜生',
];

export function containsInappropriateLanguage(text: string): boolean {
  const lower = text.toLowerCase();
  return BAD_WORDS.some((word) => lower.includes(word));
}

export function profileJob(p: CompanionProfile, lang: Lang): string {
  return lang === 'zh' ? p.jobZh : p.job;
}

export function profileTags(p: CompanionProfile, lang: Lang): string[] {
  return lang === 'zh' ? p.tagsZh : p.tags;
}

export function profileAbout(p: CompanionProfile, lang: Lang): string {
  return lang === 'zh' ? p.aboutZh : p.about;
}

export function scoreProfiles(prefs: {
  city?: string;
  state?: string;
  interests?: string[];
}): CompanionProfile[] {
  return [...PROFILES]
    .map((p) => {
      let score = p.featured ? 1 : 0;
      if (prefs.state && p.state === prefs.state) score += 4;
      if (prefs.city && p.city === prefs.city) score += 5;
      if (prefs.interests && prefs.interests.length > 0) {
        const allTags = [...p.tags, ...p.tagsZh].join(' ').toLowerCase();
        prefs.interests.forEach((interest) => {
          if (allTags.includes(interest.toLowerCase())) score += 2;
        });
      }
      return { profile: p, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.profile);
}
