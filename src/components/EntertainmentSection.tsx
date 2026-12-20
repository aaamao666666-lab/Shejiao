import { Mic, Sprout } from 'lucide-react';
import { pickLang, type Lang } from '../catalog/i18n';
import type { CompanionProfile } from '../catalog/profiles';
import type { EntertainmentTab } from '../types';
import type { HolographicWeatherState, WeatherCondition } from '../lib/weatherSystem';
import { KtvLoungeModule } from './KtvLoungeModule';
import { CityFarmModule } from './CityFarmModule';

interface EntertainmentSectionProps {
  lang: Lang;
  activeTab: EntertainmentTab;
  onTabChange: (tab: EntertainmentTab) => void;
  weather?: HolographicWeatherState;
  onChangeWeatherCondition?: (condition: WeatherCondition) => void;
  onFriendMessageAlert?: (profile: CompanionProfile, text: string) => void;
  onCaughtByDogChat?: (profile: CompanionProfile, caughtText: string) => void;
}

export function EntertainmentSection({
  lang,
  activeTab,
  onTabChange,
  weather,
  onChangeWeatherCondition,
  onFriendMessageAlert,
  onCaughtByDogChat,
}: EntertainmentSectionProps) {
  return (
    <section className="py-7 sm:py-10">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7 space-y-6">
        {/* Editorial Section Header + Mode Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E6E1D8]">
          <div>
            <p className="text-[11.5px] font-semibold tracking-[0.14em] text-[#8A7452] uppercase">
              {pickLang(lang, {
                en: 'Local Life · City Life Lounge',
                zh: '同城生活 · 娱乐社交空间',
                ko: '로컬 라이프 · 시티 라이프 라운지',
                ja: 'ローカルライフ · エンタメ・ラウンジ',
                fr: 'Vie Locale · Salon Détente',
              })}
            </p>
            <h2 className="mt-1.5 font-display text-[30px] sm:text-[38px] font-medium leading-[1.1] text-[#171614]">
              {activeTab === 'ktv'
                ? pickLang(lang, {
                    en: 'VIP Online KTV Lounge',
                    zh: 'VIP 在线 KTV 欢唱房',
                    ko: 'VIP 온라인 KTV 라운지',
                    ja: 'VIP オンライン KTV ルーム',
                    fr: 'Salon KTV VIP en ligne',
                  })
                : pickLang(lang, {
                    en: 'City Garden Farm',
                    zh: '同城庄园 · 种菜与偷菜',
                    ko: '시티 가든 농장',
                    ja: 'シティ・ガーデン農園',
                    fr: 'Ferme Jardin Urbain',
                  })}
            </h2>
            <p className="mt-2 text-[14px] text-[#4D4943] max-w-[54ch]">
              {activeTab === 'ktv'
                ? pickLang(lang, {
                    en: 'Queue karaoke tracks, switch on your live studio mic, and duet with companions.',
                    zh: '实时搜歌点唱、开启麦克风体验专业包厢音效，与好友在 VIP 包厢合唱互动。',
                    ko: '반주를 선곡하고 마이크를 켜 친구들과 VIP 룸에서 듀엣을 즐겨보세요.',
                    ja: 'カラオケ選曲やマイク歌唱で、仲間とVIPルームでデュエットを楽しめます。',
                    fr: 'Choisissez vos titres karaoké, activez votre micro et chantez en duo.',
                  })
                : pickLang(lang, {
                    en: 'Plant, tend, and harvest gourmet produce — or visit friends’ gardens to sneak ripe fruit.',
                    zh: '播种、浇水、除草与收获鲜果，更可拜访好友庄园悄悄偷摘成熟果蔬、收获互动惊喜。',
                    ko: '씨앗을 심고 물을 주며 가꾸거나 친구 농장에서 익은 작물을 수확해 보세요.',
                    ja: '作物を育てて収穫したり、フレンドの農園を訪れて収穫を体験できます。',
                    fr: 'Plantez, arrosez et récoltez, ou visitez les jardins de vos amis.',
                  })}
            </p>
          </div>

          {/* Crisp 2-Mode Switcher */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#EFECE6] border border-[#E6E1D8] self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={() => onTabChange('ktv')}
              className={`h-10 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'ktv'
                  ? 'bg-[#171614] text-white shadow-sm'
                  : 'text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <Mic className="w-4 h-4 text-[#E5D4B3]" />
              <span>
                {pickLang(lang, {
                  en: 'KTV Singing',
                  zh: '唱歌 · KTV',
                  ko: 'KTV 노래방',
                  ja: 'KTV カラオケ',
                  fr: 'KTV Chant',
                })}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('farm')}
              className={`h-10 px-4 rounded-lg text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                activeTab === 'farm'
                  ? 'bg-[#065F46]/80 backdrop-blur-md border border-[#6EE7B7]/40 text-white shadow-sm'
                  : 'text-[#4D4943] hover:text-[#171614]'
              }`}
            >
              <Sprout className="w-4 h-4 text-[#6EE7B7]" />
              <span>
                {pickLang(lang, {
                  en: 'Garden Farm',
                  zh: '庄园 · 种菜偷菜',
                  ko: '가든 농장',
                  ja: 'ガーデン農園',
                  fr: 'Ferme Jardin',
                })}
              </span>
            </button>
          </div>
        </div>

        {/* Active Entertainment Module */}
        {activeTab === 'ktv' ? (
          <KtvLoungeModule lang={lang} onFriendMessageAlert={onFriendMessageAlert} />
        ) : (
          <CityFarmModule
            lang={lang}
            weather={weather}
            onChangeWeatherCondition={onChangeWeatherCondition}
            onFriendMessageAlert={onFriendMessageAlert}
            onCaughtByDogChat={onCaughtByDogChat}
          />
        )}
      </div>
    </section>
  );
}
