/** 새 소식의 모양과 거르기. 자료는 scripts/news/syncNews.js가 만든다(news.generated.ts). */
import { TKey } from "./guideKeys";
import type { TKeyFilter } from "./parts";

/** 크게 보이는 소식. to는 「learn#signup」처럼 갈 곳 */
export type TNews = { pull: number; key: TKey; title: string; text: string; to: string };
export type TSmallNews = { pull: number; key: TKey; title: string };
export type TNewsDay = { day: string; big: TNews[]; small: TSmallNews[] };

export const matchNews = (days: TNewsDay[], key: TKeyFilter, query: string): TNewsDay[] => {
  const word = query.toLowerCase();
  const fits = (item: TSmallNews & { text?: string }) => (!key || item.key === key) && `${item.title} ${item.text ?? ""}`.toLowerCase().includes(word);
  return days.map(({ day, big, small }) => ({ day, big: big.filter(fits), small: small.filter(fits) })).filter(({ big, small }) => big.length + small.length > 0);
};

/** 첫 페이지에 보일 가장 새로운 큰 소식 */
export const latestNews = (days: TNewsDay[], count: number): TNews[] => days.flatMap(({ big }) => big).slice(0, count);
