import { ChevronDown } from 'lucide-react';
import { translate, type Lang } from '../catalog/i18n';
import { applyDynamicSupportHandle, useSiteSupportConfig } from '../lib/siteSupport';

interface GuaranteeSectionProps {
  lang: Lang;
}

export function GuaranteeSection({ lang }: GuaranteeSectionProps) {
  const supportConfig = useSiteSupportConfig();
  const t = (k: string) =>
    applyDynamicSupportHandle(translate(lang, k), supportConfig, 'matchmaker');

  const pillars = [
    { num: '01', title: t('safe.c1t'), desc: t('safe.c1d') },
    { num: '02', title: t('safe.c2t'), desc: t('safe.c2d') },
    { num: '03', title: t('safe.c3t'), desc: t('safe.c3d') },
    { num: '04', title: t('safe.c4t'), desc: t('safe.c4d') },
  ];

  const faqs = [
    { q: t('faq.q1'), a: t('faq.a1') },
    { q: t('faq.q2'), a: t('faq.a2') },
    { q: t('faq.q3'), a: t('faq.a3') },
    { q: t('faq.q4'), a: t('faq.a4') },
  ];

  return (
    <section className="py-8 sm:py-12">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-7">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left editorial statement + FAQ */}
          <div className="lg:col-span-5">
            <p className="text-[12px] font-medium tracking-[0.14em] text-[#8A7452]">
              {t('safe.eyebrow')}
            </p>
            <h2 className="mt-2 font-display text-[32px] sm:text-[38px] font-medium leading-[1.12] text-[#171614] text-balance">
              {t('safe.title')}
            </h2>
            <p className="mt-3.5 text-[14.5px] leading-[1.68] text-[#4D4943]">
              {t('safe.intro')}
            </p>

            {/* Expandable FAQ list */}
            <div className="mt-8 pt-6 border-t border-[#E6E1D8]">
              <h3 className="text-[12.5px] font-semibold tracking-wider text-[#8A7452] mb-3">
                {t('faq.title')}
              </h3>
              <div className="divide-y divide-[#E6E1D8]">
                {faqs.map((item) => (
                  <details key={item.q} className="group py-3.5">
                    <summary className="flex items-center justify-between gap-3 text-[14px] font-semibold text-[#171614] cursor-pointer list-none">
                      <span>{item.q}</span>
                      <ChevronDown className="w-4 h-4 text-[#7C766D] transition-transform duration-200 group-open:rotate-180 shrink-0" />
                    </summary>
                    <p className="mt-2 text-[13.5px] leading-relaxed text-[#4D4943]">
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </div>

          {/* Right numbered architectural 2x2 grid separated by hairline borders */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 border-t border-[#E6E1D8]">
            {pillars.map((pillar, index) => (
              <div
                key={pillar.num}
                className={`py-6 sm:py-7 border-b border-[#E6E1D8] ${
                  index % 2 === 0 ? 'sm:pr-8 sm:border-r' : 'sm:pl-8'
                }`}
              >
                <span className="font-mono-tabular text-[12px] text-[#8A7452]">
                  {pillar.num}.
                </span>
                <h3 className="mt-2 text-[16px] font-semibold text-[#171614]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-[13.5px] leading-[1.65] text-[#4D4943]">
                  {pillar.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
