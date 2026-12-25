import { ArrowRight, MessageSquare } from 'lucide-react';
import type { Lang } from '../catalog/i18n';
import type { CompanionProfile } from '../catalog/profiles';
import { useCompanions } from '../lib/companionOverrides';
import type { CompanionDailyStat } from '../types';
import { EditorialPortrait } from './EditorialPortrait';

interface AdminDailyCompanionStatsProps {
  lang: Lang;
  companionStats: CompanionDailyStat[];
  onOpenCompanionChat: (profile: CompanionProfile) => void;
}

function formatShortTime(ts: number): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '—';
  }
}

export function AdminDailyCompanionStats({
  lang,
  companionStats,
  onOpenCompanionChat,
}: AdminDailyCompanionStatsProps) {
  const isZh = lang === 'zh';
  const companions = useCompanions();
  const statById = new Map(companionStats.map((s) => [s.profileId, s]));

  const rows = companions.map((profile) => {
    const s = statById.get(profile.id);
    return {
      profile,
      todayChatUsers: s?.todayChatUsers ?? 0,
      todayOpenedOnlyUsers: s?.todayOpenedOnlyUsers ?? 0,
      todayCertifiedUsers: s?.todayCertifiedUsers ?? 0,
      todayMessages: s?.todayMessages ?? 0,
      totalChatUsers: s?.totalChatUsers ?? 0,
      totalCertifiedUsers: s?.totalCertifiedUsers ?? 0,
      totalMessages: s?.totalMessages ?? 0,
      lastActiveAt: s?.lastActiveAt ?? 0,
    };
  }).sort(
    (a, b) =>
      b.todayChatUsers - a.todayChatUsers ||
      b.todayMessages - a.todayMessages ||
      b.totalChatUsers - a.totalChatUsers ||
      b.lastActiveAt - a.lastActiveAt
  );

  const sumTodayChat = rows.reduce((acc, r) => acc + r.todayChatUsers, 0);
  const sumTodayOpenedOnly = rows.reduce((acc, r) => acc + r.todayOpenedOnlyUsers, 0);
  const sumTodayCert = rows.reduce((acc, r) => acc + r.todayCertifiedUsers, 0);
  const sumTodayMsgs = rows.reduce((acc, r) => acc + r.todayMessages, 0);

  return (
    <section className="rounded-2xl bg-white border border-[#E6E1D8] overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#EFECE6] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-[14.5px] font-semibold text-[#171614]">
            {isZh ? '各人物今日真实发起聊天与认证统计' : 'Per-Companion Active Chat & Certification Breakdown'}
          </h4>
          <p className="text-[12px] text-[#6B655D] mt-0.5">
            {isZh
              ? '按美国东部当日统计真实发送过消息的访客人数（仅点开未说话单独标示）· 点击任意行进入该人物专属聊天窗'
              : 'US Eastern operational day stats counting visitors who sent ≥1 message · click any row to open inbox'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[12px] text-[#5C564E] font-mono-tabular">
          <span>
            {isZh ? '今日实聊' : 'Active Chatters'}{' '}
            <strong className="text-[#171614]">{sumTodayChat}</strong>
            {sumTodayOpenedOnly > 0 && (
              <span className="text-[#8D867B] ml-1">
                (+{sumTodayOpenedOnly} {isZh ? '仅开窗' : 'opened'})
              </span>
            )}
          </span>
          <span aria-hidden="true" className="text-[#D7D1C6]">
            ·
          </span>
          <span>
            {isZh ? '其中已认证' : 'Certified'}{' '}
            <strong className="text-[#059669]">{sumTodayCert}</strong>
          </span>
          <span aria-hidden="true" className="text-[#D7D1C6]">
            ·
          </span>
          <span>
            {isZh ? '访客消息' : 'Visitor Msgs'}{' '}
            <strong className="text-[#8A7452]">{sumTodayMsgs}</strong>
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[680px]">
          <thead>
            <tr className="border-b border-[#EFECE6] bg-[#FAF8F4] text-[11.5px] font-semibold text-[#6B655D]">
              <th className="py-2.5 pl-4 sm:pl-5 pr-3">{isZh ? '人物' : 'Companion'}</th>
              <th className="py-2.5 px-3 text-right">{isZh ? '今日实聊人数' : 'Today Chatters'}</th>
              <th className="py-2.5 px-3 text-right">{isZh ? '今日已认证' : 'Today Certified'}</th>
              <th className="py-2.5 px-3 text-right">{isZh ? '访客消息数' : 'Visitor Msgs'}</th>
              <th className="py-2.5 px-3 text-right">{isZh ? '累计实聊 / 认证' : 'Total / Cert'}</th>
              <th className="py-2.5 px-3 text-right">{isZh ? '最近互动' : 'Last Active'}</th>
              <th className="py-2.5 pl-3 pr-4 sm:pr-5 text-right">{isZh ? '独立聊天窗' : 'Inbox'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2EEE7] text-[13px]">
            {rows.map((r) => (
              <tr
                key={r.profile.id}
                onClick={() => onOpenCompanionChat(r.profile)}
                className="hover:bg-[#FAF8F4] transition-colors cursor-pointer"
              >
                <td className="py-2.5 pl-4 sm:pl-5 pr-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8.5 h-8.5 rounded-full overflow-hidden border border-[#E6E1D8] shrink-0">
                      <EditorialPortrait profile={r.profile} compact className="w-full h-full" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-[#171614] leading-tight truncate">
                        {r.profile.name}
                      </p>
                      <p className="text-[11px] text-[#7C766D] truncate">
                        {r.profile.city}, {r.profile.state}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular">
                  <span
                    className={`font-semibold ${
                      r.todayChatUsers > 0 ? 'text-[#171614]' : 'text-[#9C958B]'
                    }`}
                  >
                    {r.todayChatUsers}
                  </span>
                  {r.todayOpenedOnlyUsers > 0 && (
                    <span className="ml-1 text-[11px] text-[#8D867B]">
                      (+{r.todayOpenedOnlyUsers})
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular">
                  <span
                    className={`font-semibold ${
                      r.todayCertifiedUsers > 0 ? 'text-[#059669]' : 'text-[#9C958B]'
                    }`}
                  >
                    {r.todayCertifiedUsers}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular text-[#5C564E]">
                  {r.todayMessages}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular text-[#5C564E]">
                  <span>{r.totalChatUsers}</span>
                  <span className="text-[#BDB6AC] mx-1">/</span>
                  <span className="text-[#8A7452] font-semibold">{r.totalCertifiedUsers}</span>
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular text-[12px] text-[#7C766D]">
                  {formatShortTime(r.lastActiveAt)}
                </td>
                <td className="py-2.5 pl-3 pr-4 sm:pr-5 text-right">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenCompanionChat(r.profile);
                    }}
                    className="h-7.5 px-2.5 rounded-lg border border-[#D7D1C6] bg-white hover:border-[#171614] text-[12px] font-medium text-[#171614] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                  >
                    <MessageSquare className="w-3 h-3 text-[#8A7452]" />
                    <span>{isZh ? '进入窗口' : 'Open'}</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
