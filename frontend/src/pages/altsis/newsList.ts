/** 새 소식의 모양과 거르기. 자료는 scripts/news/syncNews.js가 만든다(news.generated.ts). */
import { TKey } from "./guideKeys";
import type { TKeyFilter } from "./parts";

/** 크게 보이는 소식. to는 「learn#signup」처럼 갈 곳. en은 영어 화면의 글(적지 않은 소식에는 없다) */
export type TNews = { pull: number; key: TKey; title: string; text: string; to: string; en?: { title: string; text: string } };
export type TSmallNews = { pull: number; key: TKey; title: string };
export type TNewsDay = { day: string; big: TNews[]; small: TSmallNews[] };

const byNumber = ({ pull, key }: TSmallNews): TSmallNews => ({ pull, key, title: `#${pull}` });

/** 화면 언어의 소식. PR 제목은 한국어라, 영어 화면에는 영어 글이 있는 소식만 크게 보이고 나머지는 PR 번호로 적는다 */
export const newsIn = (locale: string, days: TNewsDay[]): TNewsDay[] => {
  if (locale !== "en") return days;
  return days.map(({ day, big, small }) => ({
    day,
    big: big.flatMap((item) => (item.en ? [{ ...item, ...item.en }] : [])),
    small: [...big.filter(({ en }) => !en), ...small].map(byNumber),
  }));
};

export const matchNews = (days: TNewsDay[], key: TKeyFilter, query: string): TNewsDay[] => {
  const word = query.toLowerCase();
  const fits = (item: TSmallNews & { text?: string }) => (!key || item.key === key) && `${item.title} ${item.text ?? ""}`.toLowerCase().includes(word);
  return days.map(({ day, big, small }) => ({ day, big: big.filter(fits), small: small.filter(fits) })).filter(({ big, small }) => big.length + small.length > 0);
};

/** 첫 페이지에 보일 가장 새로운 큰 소식 */
export const latestNews = (days: TNewsDay[], count: number): TNews[] => days.flatMap(({ big }) => big).slice(0, count);
