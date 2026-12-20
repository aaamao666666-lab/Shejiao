export type TravelCatalogCategory =
  | 'flight'
  | 'hotel'
  | 'restaurant'
  | 'sight'
  | 'gift'
  | 'outfit';

export interface TravelCatalogItem {
  id: string;
  category: TravelCatalogCategory;
  en: string;
  zh: string;
  descEn: string;
  descZh: string;
  provider?: string;
  officialBrand?: string;
  price: number;
  priceHint?: string;
  image: string;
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
  kw?: string;
  shopZh?: string;
  shopEn?: string;
  photoQuery?: string;
}

export const TRAVEL_ORIGINS: string[] = [
  'New York (JFK)',
  'Los Angeles (LAX)',
  'San Francisco (SFO)',
  'Chicago (ORD)',
  'Boston (BOS)',
  'Miami (MIA)',
  'Seattle (SEA)',
  'Dallas (DFW)',
];

export const TRAVEL_FLIGHTS: TravelCatalogItem[] = [
  {
    id: 'fl-delta-one',
    category: 'flight',
    en: 'Delta One Transcon · Lie-Flat Business',
    zh: '达美航空 Delta One 全平躺公务舱',
    descEn: 'Nonstop coast-to-coast cabin with priority Sky Club & champagne service.',
    descZh: '跨洲直飞平躺公务舱，含贵宾休息室与专属香槟餐食。',
    provider: 'Delta Air Lines',
    price: 1280,
    image: '/assets/travel/flight_business.jpg',
    icon: 'flight',
    kw: 'Delta One',
  },
  {
    id: 'fl-united-polaris',
    category: 'flight',
    en: 'United Polaris · First & Business',
    zh: '美联航 Polaris 尊享头等/公务舱',
    descEn: 'Direct lounge access, Saks bedding, and flexible boarding window.',
    descZh: '机场贵宾室直通、Saks 寝具套装及灵活改签保障。',
    provider: 'United Airlines',
    price: 1150,
    image: '/assets/travel/flight_business.jpg',
    icon: 'flight',
    kw: 'United Polaris',
  },
  {
    id: 'fl-aa-comfort',
    category: 'flight',
    en: 'American Flagship Main Cabin Extra',
    zh: '美国航空优选宽敞经济舱',
    descEn: 'Extra legroom, priority boarding, and direct city-to-city timing.',
    descZh: '加宽腿部空间、优先登机与精准早晚直飞时刻。',
    provider: 'American Airlines',
    price: 540,
    image: '/assets/travel/flight_economy.jpg',
    icon: 'flight',
    kw: 'Main Cabin Extra',
  },
];

export const CITY_OFFICIAL_HOTELS: Record<string, TravelCatalogItem[]> = {
  'New York': [
    {
      id: 'ht-ny-aman',
      category: 'hotel',
      en: 'Aman New York · Fifth Avenue Suite',
      zh: '纽约安缦 Fifth Avenue 尊享套房',
      descEn: 'Private fireplace sanctuary overlooking 5th Ave & 57th St.',
      descZh: '第五大道标志性静谧壁炉套房，步行可达中央公园。',
      provider: 'Aman Hotels',
      price: 1450,
      image: '/assets/travel/hotel_landmark.jpg',
      icon: 'hotel',
      photoQuery: 'Aman New York Fifth Avenue hotel exterior',
    },
    {
      id: 'ht-ny-carlyle',
      category: 'hotel',
      en: 'The Carlyle, A Rosewood Hotel',
      zh: '纽约凯雷瑰丽酒店（上东区经典）',
      descEn: 'Upper East Side heritage residence with Bemelmans jazz bar.',
      descZh: '上东区名流经典地标，楼下即是著名 Bemelmans 爵士酒廊。',
      provider: 'Rosewood Hotels',
      price: 980,
      image: '/assets/travel/hotel_boutique.jpg',
      icon: 'hotel',
      photoQuery: 'The Carlyle Rosewood Hotel New York',
    },
  ],
  'Los Angeles': [
    {
      id: 'ht-la-beverly',
      category: 'hotel',
      en: 'The Beverly Hills Hotel · Bungalow',
      zh: '比佛利山庄酒店 · 花园独栋套房',
      descEn: 'Iconic palm-fringed privacy on Sunset Boulevard.',
      descZh: '日落大道经典粉红宫殿，私密棕榈庭院独栋体验。',
      provider: 'Dorchester Collection',
      price: 1220,
      image: '/assets/travel/hotel_landmark.jpg',
      icon: 'hotel',
      photoQuery: 'The Beverly Hills Hotel California',
    },
  ],
  'San Francisco': [
    {
      id: 'ht-sf-stregis',
      category: 'hotel',
      en: 'The St. Regis San Francisco',
      zh: '旧金山瑞吉酒店（SOMA 艺术区）',
      descEn: 'Adjacent to SFMOMA with signature butler tea service.',
      descZh: '紧邻旧金山现代艺术馆，配瑞吉标志性管家下午茶。',
      provider: 'Marriott Luxury',
      price: 820,
      image: '/assets/travel/hotel_boutique.jpg',
      icon: 'hotel',
      photoQuery: 'St Regis San Francisco hotel',
    },
  ],
  Miami: [
    {
      id: 'ht-mia-faena',
      category: 'hotel',
      en: 'Faena Hotel Miami Beach · Ocean Suite',
      zh: '迈阿密法埃纳海滩海景套房',
      descEn: 'Art-forward beachfront terrace overlooking turquoise Atlantic waters.',
      descZh: '迈阿密海滩一线蔚蓝海景露台，浓郁艺术氛围。',
      provider: 'Faena Group',
      price: 960,
      image: '/assets/travel/hotel_landmark.jpg',
      icon: 'hotel',
      photoQuery: 'Faena Hotel Miami Beach',
    },
  ],
  Chicago: [
    {
      id: 'ht-chi-peninsula',
      category: 'hotel',
      en: 'The Peninsula Chicago · Grand Deluxe',
      zh: '芝加哥半岛酒店 · 尊贵套房',
      descEn: 'Magnificent Mile skyline sanctuary with Chinese-speaking concierge.',
      descZh: '密歇根大道核心地标，提供贴心中文礼宾服务。',
      provider: 'The Peninsula Hotels',
      price: 890,
      image: '/assets/travel/hotel_landmark.jpg',
      icon: 'hotel',
      photoQuery: 'The Peninsula Chicago hotel',
    },
  ],
  Boston: [
    {
      id: 'ht-bos-newbury',
      category: 'hotel',
      en: 'The Newbury Boston · Park View',
      zh: '波士顿纽伯里公园景观酒店',
      descEn: 'Overlooking Public Garden & Newbury Street boutiques.',
      descZh: '直面波士顿公共花园与纽伯里精品街区。',
      provider: 'Leading Hotels',
      price: 780,
      image: '/assets/travel/hotel_boutique.jpg',
      icon: 'hotel',
      photoQuery: 'The Newbury Boston hotel',
    },
  ],
};

export const TRAVEL_HOTELS: TravelCatalogItem[] = [
  ...CITY_OFFICIAL_HOTELS['New York'],
  ...CITY_OFFICIAL_HOTELS['Los Angeles'],
  ...CITY_OFFICIAL_HOTELS['San Francisco'],
  ...CITY_OFFICIAL_HOTELS['Miami'],
  ...CITY_OFFICIAL_HOTELS['Chicago'],
  ...CITY_OFFICIAL_HOTELS['Boston'],
];

export function getHotelsForCity(city: string): TravelCatalogItem[] {
  const exact = CITY_OFFICIAL_HOTELS[city];
  if (exact && exact.length > 0) return exact;
  return [
    {
      id: `ht-${city.toLowerCase().replace(/\s+/g, '-')}-landmark`,
      category: 'hotel',
      en: `${city} Four Seasons Skyline Suite`,
      zh: `${city} 四季酒店天际线景观套房`,
      descEn: `Flagship five-star suite in central ${city} with late checkout.`,
      descZh: `${city} 核心区旗舰五星套房，含双早与延迟退房礼遇。`,
      provider: 'Four Seasons',
      price: 880,
      image: '/assets/travel/hotel_landmark.jpg',
      icon: 'hotel',
      photoQuery: `Four Seasons Hotel ${city}`,
    },
    {
      id: `ht-${city.toLowerCase().replace(/\s+/g, '-')}-boutique`,
      category: 'hotel',
      en: `${city} Rosewood Conservatory Room`,
      zh: `${city} 瑰丽精品私享雅居`,
      descEn: `Quiet residential-style luxury in ${city}’s finest neighborhood.`,
      descZh: `位于 ${city} 优雅社区的静谧私宅式奢华酒店。`,
      provider: 'Rosewood Hotels',
      price: 690,
      image: '/assets/travel/hotel_boutique.jpg',
      icon: 'hotel',
      photoQuery: `Luxury boutique hotel ${city}`,
    },
  ];
}

export const CITY_OFFICIAL_RESTAURANTS: Record<string, TravelCatalogItem[]> = {
  'New York': [
    {
      id: 'rs-ny-lebernardin',
      category: 'restaurant',
      en: 'Le Bernardin · Chef Tasting Table',
      zh: '纽约 Le Bernardin 米其林三星海鲜品鉴',
      descEn: 'Midtown 3-Michelin-star seafood tasting with Sommelier pairing.',
      descZh: '曼哈顿中城传奇三星法餐海鲜，含侍酒师甄选配酒。',
      provider: 'Le Bernardin',
      price: 420,
      image: '/assets/travel/dining_tasting.jpg',
      icon: 'restaurant',
      photoQuery: 'Le Bernardin New York dining room',
    },
    {
      id: 'rs-ny-baccarat',
      category: 'restaurant',
      en: 'Baccarat Grand Salon · Afternoon Tea',
      zh: '巴卡拉水晶宫殿 · 午后茶叙双人座',
      descEn: 'Crystal chandeliers, artisanal pastries & loose-leaf oolong.',
      descZh: '水晶灯影下的私密茶席，配精致法点与手冲乌龙。',
      provider: 'Baccarat Salon',
      price: 210,
      image: '/assets/travel/dining_tea.jpg',
      icon: 'restaurant',
      photoQuery: 'Baccarat Hotel New York Grand Salon',
    },
  ],
  'Los Angeles': [
    {
      id: 'rs-la-providence',
      category: 'restaurant',
      en: 'Providence · Pacific Tasting Menu',
      zh: '洛杉矶 Providence 二星海鲜主厨菜单',
      descEn: 'Seasonal California coastal seafood in an intimate dining room.',
      descZh: '加州海岸时令海鲜细腻呈现，安静柔和的晚餐光影。',
      provider: 'Providence LA',
      price: 390,
      image: '/assets/travel/dining_tasting.jpg',
      icon: 'restaurant',
      photoQuery: 'Providence restaurant Los Angeles',
    },
  ],
  'San Francisco': [
    {
      id: 'rs-sf-benu',
      category: 'restaurant',
      en: 'Benu · Asian-Inspired Michelin Tasting',
      zh: '旧金山 Benu 亚洲风味米其林三星晚宴',
      descEn: 'Refined Cantonese & Korean echoes in SOMA courtyard.',
      descZh: '融合粤菜与东亚风味的细腻三星菜单，私密静谧庭院。',
      provider: 'Benu SF',
      price: 430,
      image: '/assets/travel/dining_tasting.jpg',
      icon: 'restaurant',
      photoQuery: 'Benu restaurant San Francisco',
    },
  ],
};

export const TRAVEL_RESTAURANTS: TravelCatalogItem[] = [
  ...CITY_OFFICIAL_RESTAURANTS['New York'],
  ...CITY_OFFICIAL_RESTAURANTS['Los Angeles'],
  ...CITY_OFFICIAL_RESTAURANTS['San Francisco'],
];

export function getRestaurantsForCity(city: string): TravelCatalogItem[] {
  const exact = CITY_OFFICIAL_RESTAURANTS[city];
  if (exact && exact.length > 0) return exact;
  return [
    {
      id: `rs-${city.toLowerCase().replace(/\s+/g, '-')}-tasting`,
      category: 'restaurant',
      en: `${city} Private Chef Tasting Table`,
      zh: `${city} 主厨定制私房晚宴`,
      descEn: `Quiet corner booth for two with seasonal coastal tasting courses.`,
      descZh: `静谧卡座双人套餐，精选时令主厨品鉴菜单。`,
      provider: 'Michelin Guide Partner',
      price: 340,
      image: '/assets/travel/dining_tasting.jpg',
      icon: 'restaurant',
      photoQuery: `Fine dining restaurant ${city}`,
    },
    {
      id: `rs-${city.toLowerCase().replace(/\s+/g, '-')}-tea`,
      category: 'restaurant',
      en: `${city} Conservatory Afternoon Tea`,
      zh: `${city} 花园阳光午后茶座`,
      descEn: `Single-estate Taiwanese oolong, scones, and unhurried conversation.`,
      descZh: `高山乌龙茶配手作司康甜点，适合一下午轻声聊天。`,
      provider: 'Tea & Pastry Salon',
      price: 165,
      image: '/assets/travel/dining_tea.jpg',
      icon: 'restaurant',
      photoQuery: `Luxury afternoon tea ${city}`,
    },
  ];
}

export const TRAVEL_SIGHTS: TravelCatalogItem[] = [
  {
    id: 'sg-gallery',
    category: 'sight',
    en: 'Private Contemporary Art Gallery Docent Tour',
    zh: '当代艺术画廊私享导览',
    descEn: 'Unhurried gallery walk during quiet afternoon hours.',
    descZh: '避开人潮的午后看展时光，边走边聊创作与审美。',
    provider: 'Museum & Gallery Circle',
    price: 190,
    image: '/assets/travel/sight_gallery.jpg',
    icon: 'sight',
  },
  {
    id: 'sg-waterfront',
    category: 'sight',
    en: 'Golden-Hour Waterfront Yacht & Promenade',
    zh: '日落滨水游艇与港湾漫步',
    descEn: 'Private sunset harbor cruise with champagne & sea breeze.',
    descZh: '黄昏港口微风与私家游艇甲板，看整座城市亮起灯火。',
    provider: 'Harbor Concierge',
    price: 460,
    image: '/assets/travel/sight_waterfront.jpg',
    icon: 'sight',
  },
];

export const TRAVEL_FLOWERS: TravelCatalogItem[] = [
  {
    id: 'fw-champagne-rose',
    category: 'gift',
    en: 'Champagne Rose & White Ranunculus Atelier Bouquet',
    zh: '香槟玫瑰与白洋牡丹花艺师手捧花束',
    descEn: 'Hand-tied 24 stems wrapped in Italian linen ribbon with handwritten card.',
    descZh: '24支进口香槟玫瑰配白洋牡丹，意大利亚麻丝带手写贺卡当日送达。',
    provider: 'Atelier Flora',
    price: 160,
    image: '/assets/travel/gift_bouquet.jpg',
    icon: 'bouquet',
    shopZh: '同城花艺专送',
    shopEn: 'Same-Day Florist',
  },
  {
    id: 'fw-orchid-box',
    category: 'gift',
    en: 'Ivory Phalaenopsis Ceramic Table Arrangement',
    zh: '素雅白蝴蝶兰青瓷花礼',
    descEn: 'Long-blooming white orchids styled for hotel suite or apartment foyer.',
    descZh: '适合送至酒店套房或居室案头的高雅蝴蝶兰盆艺。',
    provider: 'Atelier Flora',
    price: 195,
    image: '/assets/florist_bouquet.jpg',
    icon: 'bouquet',
    shopZh: '同城花艺专送',
    shopEn: 'Same-Day Florist',
  },
];

export const TRAVEL_GIFTS: TravelCatalogItem[] = [
  ...TRAVEL_FLOWERS,
  {
    id: 'gf-candle',
    category: 'gift',
    en: 'Diptyque & Atelier Sandalwood Amber Candle',
    zh: '檀木琥珀限定香氛蜡烛礼盒',
    descEn: 'Hand-poured beeswax scent evoking warm cedar, fig leaf, and evening calm.',
    descZh: '温和清雅的雪松无花果木质香调，礼盒丝带封装。',
    provider: 'Maison Scent',
    price: 145,
    image: '/assets/travel/gift_candle.jpg',
    icon: 'candle',
    shopZh: '香氛礼盒馆',
    shopEn: 'Scent Atelier',
  },
  {
    id: 'gf-scarf',
    category: 'gift',
    en: 'Mulberry Silk & Cashmere Travel Stole',
    zh: '桑蚕丝羊绒双面披肩礼盒',
    descEn: 'Featherlight champagne-sand wrap tailored for evening terrace breeze.',
    descZh: '香槟米色真丝羊绒混纺披肩，轻盈保暖适合晚风或机舱。',
    provider: 'Loro Cashmere Edit',
    price: 380,
    image: '/assets/travel/gift_scarf.jpg',
    icon: 'scarf',
    shopZh: '丝绒配饰礼遇',
    shopEn: 'Silk & Cashmere',
  },
  {
    id: 'gf-tea',
    category: 'gift',
    en: 'Brass Tin Vintage Alishan High-Mountain Oolong',
    zh: '黄铜罐装 · 阿里山高冷手采乌龙茶礼',
    descEn: 'Spring-harvested whole leaves sealed in brushed brass caddy.',
    descZh: '春茶手采高山乌龙，配雅致拉丝黄铜茶叶罐。',
    provider: 'Formosa Tea House',
    price: 185,
    image: '/assets/travel/gift_tea.jpg',
    icon: 'tea',
    shopZh: '茗茶伴手礼',
    shopEn: 'Heritage Tea',
  },
];

export const TRAVEL_OUTFITS: TravelCatalogItem[] = [
  {
    id: 'ot-silk-dress',
    category: 'outfit',
    en: 'Champagne Bias-Cut Silk Midi Dress',
    zh: '香槟色斜裁真丝中长裙',
    descEn: 'Fluid 22-momme mulberry silk tailored for Michelin dinner evenings.',
    descZh: '22姆米重磅桑蚕丝斜裁裙装，晚宴约会低调显气质。',
    provider: 'Atelier Wardrobe',
    price: 420,
    image: '/assets/travel/outfit_dress.jpg',
    icon: 'dress',
  },
  {
    id: 'ot-cashmere-knit',
    category: 'outfit',
    en: 'Oatmeal Fine-Gauge Cashmere Crewneck',
    zh: '燕麦色极细山羊绒针织衫',
    descEn: 'Soft everyday knitwear for gallery walks & autumn afternoons.',
    descZh: '细腻羊绒手感，适合午后咖啡馆或美术馆漫步穿搭。',
    provider: 'Atelier Wardrobe',
    price: 310,
    image: '/assets/travel/outfit_knit.jpg',
    icon: 'knit',
  },
  {
    id: 'ot-linen-shirt',
    category: 'outfit',
    en: 'Crisp Ivory Linen-Silk Resort Shirt',
    zh: '象牙白丝麻度假宽松衬衫',
    descEn: 'Breathable coastal tailoring for Miami or SoCal mornings.',
    descZh: '透气亲肤真丝亚麻混纺，海滨度假随性优雅。',
    provider: 'Atelier Wardrobe',
    price: 240,
    image: '/assets/travel/outfit_shirt.jpg',
    icon: 'shirt',
  },
  {
    id: 'ot-suede-loafers',
    category: 'outfit',
    en: 'Italian Espresso Suede Driving Loafers',
    zh: '意式深咖绒面牛皮乐福鞋',
    descEn: 'Supple unlined suede built for effortless city strolling.',
    descZh: '柔软意式绒面工艺，兼顾全天舒适行走与体面质感。',
    provider: 'Atelier Wardrobe',
    price: 360,
    image: '/assets/travel/outfit_loafers.jpg',
    icon: 'shoes',
  },
];
