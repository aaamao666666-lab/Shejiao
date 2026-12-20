import type { Lang } from './i18n';
import portraitMichelle from '../assets/images/portrait_michelle_nyc_1797537652666.jpg';
import portraitVivian from '../assets/images/portrait_vivian_chicago_1797537650019.jpg';
import portraitSophia from '../assets/images/portrait_sophia_miami_1797537653624.jpg';
import portraitDiana from '../assets/images/portrait_diana_boston_1797537652247.jpg';
import portraitGrace from '../assets/images/portrait_grace_brooklyn_1797537651306.jpg';
import portraitSerena from '../assets/images/portrait_serena_coastal_1797537650604.jpg';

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
  moments: ProfileMoment[];
  comments: ProfileComment[];
}

export const PROFILES: CompanionProfile[] = [
  {
    id: 'p1',
    name: 'Michelle Lin (林微岚)',
    firstName: 'Michelle',
    age: 37,
    city: 'New York',
    state: 'NY',
    coordinates: '40.7614° N, 73.9776° W',
    atelierTone: 'from-[#F2ECE3] to-[#E2D6C5]',
    img: portraitMichelle,
    featured: true,
    job: 'Gallery & Art Advisor',
    jobZh: '上东区私人艺术顾问',
    tags: ['Fine Dining', 'Art', 'Afternoon Tea', 'Travel', 'Resort Suites'],
    tagsZh: ['米其林餐饮', '当代艺术', '午后茶叙', '度假出行', '精品套房'],
    about:
      'Born in Shanghai, 14 years in Manhattan. Calm, observant, and fond of late-afternoon galleries, quiet corner bistros, and unhurried conversation.',
    aboutZh:
      '上海出生、在曼哈顿生活十四年。性格温润通透，平时喜欢下午去切尔西看展、找一家安静角落喝手冲或白葡萄酒，不急着赶时间。',
    greeting: 'Just wrapped up a small gallery preview near 57th. How is your evening looking?',
    greetingZh: '刚在五十七街这边看完一个小型预展，正端着杯水歇口气，你今晚忙吗？',
    moments: [
      {
        id: 'm1-1',
        location: 'Upper East Side, NY',
        days: 1,
        en: 'Stopped by a sunlit courtyard cafe after visiting a collector on Madison Ave.',
        zh: '从麦迪逊大道藏家家里出来，在街角晒着太阳喝了半杯冰美式。',
      },
      {
        id: 'm1-2',
        location: 'Chelsea, Manhattan',
        days: 4,
        en: 'New ceramic sculpture exhibition felt wonderfully quiet before 4 PM.',
        zh: '下午四点前的切尔西画廊人很少，陶艺展的光影特别舒服。',
      },
    ],
    comments: [
      {
        id: 'c1-1',
        who: 'Daniel W.',
        en: 'Thoughtful conversation and effortless company around Midtown.',
        zh: '聊天非常舒服，对纽约的画廊和餐厅如数家珍，很照顾人情绪。',
      },
    ],
  },
  {
    id: 'p2',
    name: 'Vivian Shen (沈清婉)',
    firstName: 'Vivian',
    age: 38,
    city: 'Chicago',
    state: 'IL',
    coordinates: '41.8942° N, 87.6244° W',
    atelierTone: 'from-[#ECE8E1] to-[#D9D1C4]',
    img: portraitVivian,
    featured: true,
    job: 'Architectural Interior Stylist',
    jobZh: '高端住宅软装设计师',
    tags: ['Afternoon Tea', 'Cooking', 'Pets', 'Fine Dining', 'Shopping'],
    tagsZh: ['下午茶', '家常烹饪', '萌宠日常', '私房菜', '精品逛街'],
    about:
      'Grew up in Hangzhou, now rooted near Gold Coast Chicago. Soft-spoken, practical, loves simmering soup on rainy evenings and lakeside walks.',
    aboutZh:
      '杭州姑娘，定居芝加哥黄金海岸多年。说话慢条斯理、很有生活气息，休息天喜欢在家煲汤逗猫，也爱沿密歇根湖散步。',
    greeting: 'Just got back from checking fabric samples downtown—the lake wind is brisk today.',
    greetingZh: '刚去市中心看完布料小样回来，湖边风还挺凉的，你那边天气怎么样？',
    moments: [
      {
        id: 'm2-1',
        location: 'Gold Coast, Chicago',
        days: 2,
        en: 'Simmered lotus root & pork rib soup at home while sketching a dining room layout.',
        zh: '在家慢慢炖了一锅莲藕排骨汤，顺手把客户餐厅的软装配色改完了。',
      },
    ],
    comments: [
      {
        id: 'c2-1',
        who: 'Kenneth L.',
        en: 'Warm, grounded, and genuine—felt like catching up with an old friend.',
        zh: '特别真实温和，像和认识很久的老朋友散步聊天一样自然。',
      },
    ],
  },
  {
    id: 'p3',
    name: 'Sophia Tang (唐舒雅)',
    firstName: 'Sophia',
    age: 36,
    city: 'Miami',
    state: 'FL',
    coordinates: '25.8130° N, 80.1225° W',
    atelierTone: 'from-[#F5EDE4] to-[#E5D4C0]',
    img: portraitSophia,
    featured: true,
    job: 'Luxury Resort & Yacht Curator',
    jobZh: '海滨度假与游艇生活方式顾问',
    tags: ['Scenic', 'Resort Suites', 'Travel', 'Heels', 'Fine Dining'],
    tagsZh: ['海滨风景', '度假套房', '轻松旅行', '高跟鞋穿搭', '露台晚餐'],
    about:
      'Raised between Guangzhou and Singapore before settling in Miami Beach. Sunny, relaxed, and always up for seaside dining and coastal road trips.',
    aboutZh:
      '在广州与新加坡长大，现在常驻迈阿密海滩。性格爽朗不扭捏，喜欢看海喝香槟、去 Keys 自驾吹风，也很会挑舒服的海景套房。',
    greeting: 'Sitting on the terrace watching the ocean turn gold—ready for a relaxed chat?',
    greetingZh: '刚坐在露台看海边天色慢慢变暖，正闲着呢，聊聊最近去哪玩？',
    moments: [
      {
        id: 'm3-1',
        location: 'Miami Beach, FL',
        days: 1,
        en: 'Evening breeze at South Pointe Pier with chilled white wine.',
        zh: '傍晚在 South Pointe 吹着海风喝了杯冰镇白葡萄酒，特别解压。',
      },
    ],
    comments: [
      {
        id: 'c3-1',
        who: 'Eric Z.',
        en: 'Effortlessly bright energy and knows every hidden waterfront spot in Miami.',
        zh: '人非常随和开朗，对迈阿密海边的餐厅和游艇码头特别熟。',
      },
    ],
  },
  {
    id: 'p4',
    name: 'Diana Zhou (周映真)',
    firstName: 'Diana',
    age: 39,
    city: 'Boston',
    state: 'MA',
    coordinates: '42.3519° N, 71.0771° W',
    atelierTone: 'from-[#EAEBE7] to-[#D5D7CE]',
    img: portraitDiana,
    featured: true,
    job: 'Biotech Investment Consultant',
    jobZh: '波士顿生命科学投资顾问',
    tags: ['Art', 'Afternoon Tea', 'Fine Dining', 'Travel', 'Scenic'],
    tagsZh: ['看展阅读', '英式下午茶', '波士顿龙虾与法餐', '自驾赏秋', '湖畔散步'],
    about:
      'Originally from Nanjing, MIT alumna. Thoughtful listener, understated humor, enjoys Back Bay strolls, classical concerts, and meaningful late-evening talks.',
    aboutZh:
      '南京人，波士顿住了十来年。习惯先听别人说完再慢慢接话，偶尔带一点冷幽默，喜欢在 Back Bay 散步、听交响乐和喝热乌龙。',
    greeting: 'Finished reading a dense deck and stepped out for hot oolong. How is your day going?',
    greetingZh: '刚把一份项目资料看完，出来泡了杯热乌龙透口气，你今天忙不忙？',
    moments: [
      {
        id: 'm4-1',
        location: 'Back Bay, Boston',
        days: 3,
        en: 'Walked down Commonwealth Ave as the afternoon light hit the brownstones.',
        zh: '下午四点阳光斜照在红砖老建筑上，走了一段路心情很好。',
      },
    ],
    comments: [
      {
        id: 'c4-1',
        who: 'Raymond C.',
        en: 'Sharp mind paired with remarkably gentle company.',
        zh: '学识深厚却完全不端着，相处起来特别让人安心。',
      },
    ],
  },
  {
    id: 'p5',
    name: 'Grace Wu (吴知夏)',
    firstName: 'Grace',
    age: 36,
    city: 'Brooklyn',
    state: 'NY',
    coordinates: '40.7033° N, 73.9881° W',
    atelierTone: 'from-[#F1E8E2] to-[#DECFC5]',
    img: portraitGrace,
    featured: true,
    job: 'Independent Fragrance & Editorial Stylist',
    jobZh: '独立香氛与时尚造型主理人',
    tags: ['Shopping', 'Art', 'Heels', 'Afternoon Tea', 'Pets'],
    tagsZh: ['买手店探店', '艺术展览', '优雅穿搭', '手冲咖啡', '撸猫日常'],
    about:
      'From Chengdu, living in DUMBO Brooklyn. Gentle, tactile, obsessed with niche woody perfumes, vinyl jazz, and sunlit neighborhood bakeries.',
    aboutZh:
      '成都人在布鲁克林 DUMBO。说话带点慵懒软糯，平时爱调木质香、逛小众买手店，也喜欢抱着猫听黑胶唱片。',
    greeting: 'Just brewed a pot of jasmine tea in my studio—feel like chatting for a bit?',
    greetingZh: '刚在工作室泡了一壶茉莉花茶，外头挺安静的，想聊两句吗？',
    moments: [
      {
        id: 'm5-1',
        location: 'DUMBO, Brooklyn',
        days: 2,
        en: 'Picked up warm croissants down by the river before blending a cedar scent.',
        zh: '早上沿着河边买了个热可颂，回来试了款新的雪松香调。',
      },
    ],
    comments: [
      {
        id: 'c5-1',
        who: 'Victor H.',
        en: 'Wonderful sense of style and super easy to talk with.',
        zh: '审美品味一绝，讲话温柔又有趣。',
      },
    ],
  },
  {
    id: 'p6',
    name: 'Serena Chen (陈诗雨)',
    firstName: 'Serena',
    age: 38,
    city: 'Los Angeles',
    state: 'CA',
    coordinates: '34.0736° N, 118.4004° W',
    atelierTone: 'from-[#EFEAE2] to-[#DDD2C2]',
    img: portraitSerena,
    featured: true,
    job: 'Private Family Office Liaison',
    jobZh: '比佛利家族办公室私人助理',
    tags: ['Fine Dining', 'Resort Suites', 'Travel', 'Shopping', 'Cooking'],
    tagsZh: ['高端晚宴', '奢华酒店', '周末出行', '私享逛街', '家庭烘焙'],
    about:
      'Taipei-born, based in Beverly Hills. Poised, warm, attentive to small comforts—whether booking a quiet Malibu patio or remembering how you take your tea.',
    aboutZh:
      '台北女生，常驻洛杉矶比佛利。做事细心周到、讲话柔和，记得住身边人喝茶的小习惯，周末喜欢去马里布看海吃早午餐。',
    greeting: 'Just got back to Beverly Hills from a quick coastal drive. How has your week been?',
    greetingZh: '刚从海边开回来停好车，这周过得累不累？',
    moments: [
      {
        id: 'm6-1',
        location: 'Malibu, CA',
        days: 1,
        en: 'Quiet coastal brunch watching surfers before traffic picked up.',
        zh: '趁下午还没堵车前在海边吃了顿很慢的早午餐。',
      },
    ],
    comments: [
      {
        id: 'c6-1',
        who: 'Jason M.',
        en: 'Gracious, punctual, and deeply considerate.',
        zh: '非常懂礼貌又体贴，细节照顾得让人挑不出毛病。',
      },
    ],
  },
  {
    id: 'p7',
    name: 'Claire Xu (许若宁)',
    firstName: 'Claire',
    age: 37,
    city: 'San Francisco',
    state: 'CA',
    coordinates: '37.7897° N, 122.4014° W',
    atelierTone: 'from-[#EAEBE6] to-[#D4D6CC]',
    img: '/assets/aistudio/IMG_9525_5caf2da9.jpeg',
    featured: false,
    job: 'Venture Partner & Tea Collector',
    jobZh: '硅谷早期基金合伙人 · 藏茶人',
    tags: ['Afternoon Tea', 'Travel', 'Art', 'Scenic', 'Fine Dining'],
    tagsZh: ['高山茶席', '纳帕品酒', '艺术展馆', '海湾风景', '私房晚宴'],
    about:
      'Beijing native in Pacific Heights. Crisp, warm, unhurried—loves Napa Valley weekend drives, Taiwanese oolong, and quiet rooftop conversations.',
    aboutZh:
      '北京姑娘，住在旧金山 Pacific Heights。性格干练但不强势，周末爱开车去纳帕山谷晒太阳喝茶，聊天特别让人放松。',
    greeting: 'Pouring a second steep of Alishan oolong—what city are you in tonight?',
    greetingZh: '正泡第二泡阿里山乌龙呢，你今晚在哪个城市？',
    moments: [
      {
        id: 'm7-1',
        location: 'Pacific Heights, SF',
        days: 2,
        en: 'Bay fog cleared right at sunset over the Golden Gate.',
        zh: '傍晚雾散得刚刚好，从窗口看见金门大桥那边的晚霞。',
      },
    ],
    comments: [],
  },
  {
    id: 'p8',
    name: 'Evelyn Gu (顾晚晴)',
    firstName: 'Evelyn',
    age: 39,
    city: 'Seattle',
    state: 'WA',
    coordinates: '47.6101° N, 122.3421° W',
    atelierTone: 'from-[#EAECE8] to-[#D2D8CE]',
    img: '/assets/aistudio/IMG_9526_e99b187d.jpeg',
    featured: false,
    job: 'Classical Cellist & Music Curator',
    jobZh: '大提琴演奏家与音乐沙龙策展人',
    tags: ['Art', 'Cooking', 'Pets', 'Afternoon Tea', 'Scenic'],
    tagsZh: ['古典音乐', '手冲与烘焙', '庭院萌宠', '热茶书房', '雨林公园'],
    about:
      'Suzhou native in Bellevue & Seattle. Gentle cadence, calming voice, loves rainy afternoons, homemade dumplings, and fireplace playlists.',
    aboutZh:
      '苏州人在西雅图。声线柔和沉静，最享受西雅图下雨天待在家里煮茶、包小馄饨和弹琴听歌。',
    greeting: 'Just put the cello back in its case—pouring some warm pear tea now.',
    greetingZh: '刚练完琴把琴盒收好，倒了杯热雪梨茶坐下来休息会儿。',
    moments: [
      {
        id: 'm8-1',
        location: 'Bellevue, WA',
        days: 3,
        en: 'Rainy afternoon listening to Debussy with fresh ginger tea.',
        zh: '窗外下着小雨，屋里听着德彪西喝姜茶，时间过得很慢。',
      },
    ],
    comments: [],
  },
  {
    id: 'p9',
    name: 'Nora Ye (叶安恬)',
    firstName: 'Nora',
    age: 35,
    city: 'Austin',
    state: 'TX',
    coordinates: '30.2672° N, 97.7431° W',
    atelierTone: 'from-[#F3EAE2] to-[#E1D2C3]',
    img: '/assets/aistudio/IMG_9527_65a1836a.jpeg',
    featured: false,
    job: 'Boutique Hospitality Partner',
    jobZh: '精品设计酒店与私宴合伙人',
    tags: ['Travel', 'Resort Suites', 'Cooking', 'Pets', 'Fine Dining'],
    tagsZh: ['精品酒店', '私密套房', '手冲咖啡', '公园遛狗', '私宴料理'],
    about:
      'From Xiamen, now enjoying sunlit Lake Austin. Easygoing, humorous, loves morning dog walks, live acoustic sets, and spontaneous foodie trips.',
    aboutZh:
      '厦门女生，现在在奥斯汀湖边生活。性格随和爱笑、一点不端着，早上爱遛狗喝冰拿铁，晚上喜欢听现场民谣。',
    greeting: 'Just got back from walking my golden retriever by the lake—need a quick water break!',
    greetingZh: '刚牵着金毛从湖边散步回来，喘口气喝口水，你那会儿方便聊吗？',
    moments: [
      {
        id: 'm9-1',
        location: 'Lake Austin, TX',
        days: 2,
        en: 'Golden hour on the dock with brisket tacos and sparkling water.',
        zh: '湖边日落配气泡水，风一吹整个人都轻快了。',
      },
    ],
    comments: [],
  },
  {
    id: 'p10',
    name: 'Hannah Zhao (赵疏影)',
    firstName: 'Hannah',
    age: 40,
    city: 'Washington',
    state: 'DC',
    coordinates: '38.9072° N, 77.0369° W',
    atelierTone: 'from-[#EDEBE6] to-[#DAD5CA]',
    img: '/assets/aistudio/IMG_9528_4c1ba6cc.jpeg',
    featured: false,
    job: 'Diplomatic Protocol & Cultural Host',
    jobZh: '文化沙龙与国际礼宾顾问',
    tags: ['Fine Dining', 'Art', 'Afternoon Tea', 'Travel', 'Resort Suites'],
    tagsZh: ['外交礼仪晚宴', '博物馆特展', '雅致茶室', '跨城旅行', '静谧套房'],
    about:
      'Born in Beijing, 16 years in Georgetown DC. Graceful, well-spoken, deeply composed—at home in quiet embassy dinners or cherry-blossom walks.',
    aboutZh:
      '在华盛顿乔治城生活十六年。谈吐大方得体、阅历丰富却很有亲和力，懂得在任何场合让人如沐春风。',
    greeting: 'Quiet evening in Georgetown—just stepping inside from dinner.',
    greetingZh: '乔治城的夜里真安静，刚吃完晚饭回家坐下，要不要聊几句？',
    moments: [
      {
        id: 'm10-1',
        location: 'Georgetown, DC',
        days: 4,
        en: 'Evening stroll along the C&O Canal after a private cultural salon.',
        zh: '沙龙结束后沿运河走了十来分钟，街灯映在水面上特别好看。',
      },
    ],
    comments: [],
  },
  {
    id: 'p11',
    name: 'Audrey Bai (白芷晴)',
    firstName: 'Audrey',
    age: 37,
    city: 'San Diego',
    state: 'CA',
    coordinates: '32.8328° N, 117.2713° W',
    atelierTone: 'from-[#F1EDE4] to-[#E0D7C5]',
    img: '/assets/aistudio/IMG_9529_baf4b045.jpeg',
    featured: false,
    job: 'Wellness & Botanical Retreat Host',
    jobZh: '拉霍亚疗愈庄园与花艺主理人',
    tags: ['Scenic', 'Pets', 'Cooking', 'Afternoon Tea', 'Resort Suites'],
    tagsZh: ['海崖日落', '园艺撸猫', '健康轻食', '乌龙茶席', '海景别墅'],
    about:
      'Kunming native overlooking La Jolla Cove. Gentle, unhurried, deeply soothing—tends coastal succulents, brews Yunnan pu-erh, and enjoys ocean breezes.',
    aboutZh:
      '云南昆明姑娘，住在圣地亚哥拉霍亚海边。性格温和慢热又很暖心，平时照料院子里的多肉和玫瑰，泡一壶云南熟普看海。',
    greeting: 'The sea breeze in La Jolla is so gentle today—just made a fresh pot of pu-erh.',
    greetingZh: '今天拉霍亚的海风特别柔，刚泡好一壶熟普，过来陪我坐着聊会儿天？',
    moments: [
      {
        id: 'm11-1',
        location: 'La Jolla, CA',
        days: 1,
        en: 'Watched sea lions down on the rocks while sipping Yunnan black tea.',
        zh: '端着云南红茶在崖边看海狮晒太阳，一下午都不想动。',
      },
    ],
    comments: [],
  },
];

export const US_STATES: string[] = Array.from(new Set(PROFILES.map((p) => p.state)));

export const FILTER_INTERESTS: Array<{ key: string; en: string; zh: string }> = [
  { key: 'Fine Dining', en: 'Fine Dining', zh: '米其林 / 晚宴' },
  { key: 'Afternoon Tea', en: 'Afternoon Tea', zh: '午后茶叙' },
  { key: 'Art', en: 'Art & Galleries', zh: '艺术看展' },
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
  limit = 4
): CompanionProfile[] {
  const cityLower = (prefs.city || '').trim().toLowerCase();
  const qLower = (prefs.query || '').trim().toLowerCase();
  const wantedTags = [...(prefs.interests || []), ...(prefs.tags || [])].map((t) => t.toLowerCase());

  const scored = PROFILES.map((p) => {
    let score = p.featured ? 2 : 0;
    if (cityLower && (p.city.toLowerCase().includes(cityLower) || p.state.toLowerCase() === cityLower)) {
      score += 10;
    }
    const allTags = [...p.tags, ...p.tagsZh].map((t) => t.toLowerCase());
    for (const wt of wantedTags) {
      if (allTags.some((t) => t.includes(wt) || wt.includes(t))) score += 4;
    }
    if (qLower) {
      const hay = `${p.name} ${p.city} ${p.job} ${p.jobZh} ${p.about} ${p.aboutZh} ${allTags.join(' ')}`.toLowerCase();
      if (hay.includes(qLower)) score += 6;
    }
    return { p, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.p);
}
