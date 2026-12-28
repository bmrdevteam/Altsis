/**
 * 스킬과 카드의 그림(24 격자). 작게 놓여도(목록·단추 18px) 서로 헷갈리지 않게 겉모양이 다 다르다.
 * line은 굵기 2의 선, soft는 같은 색을 옅게 칠한 면, solid는 꽉 찬 작은 모양이다(brand면 Alter 별 색).
 * 한 그림은 한 스킬에만 쓴다(ToneCard.test.tsx가 지킨다).
 */
export type TShape = { line: string; soft?: string; solid?: string; brand?: boolean };

const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1-${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1-${r}-${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r}-${r}z`;
const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0z`;

const TILES = [box(3, 3, 7.5, 7.5, 2), box(3, 13.5, 7.5, 7.5, 2), box(13.5, 13.5, 7.5, 7.5, 2)].join("");
const PAGE = "M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z";
const BOOK = "M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2z";
const PENCIL = "M15.8 4.2a2.4 2.4 0 0 1 3.4 0l.6.6a2.4 2.4 0 0 1 0 3.4L9 19l-5 1 1-5z";

export const SHAPES = {
  /** 스킬 단추: 여러 도구 가운데 하나가 Alter의 별이다 */
  skills: { line: TILES, soft: TILES, solid: "M17.25 1.2l1.65 3.9 3.9 1.65-3.9 1.65-1.65 3.9-1.65-3.9-3.9-1.65 3.9-1.65z", brand: true },
  /** 수업: 펼친 책 */
  lesson: { line: `${BOOK}M12 6.5v14`, soft: BOOK },
  /** 평가: 리본 달린 상장 메달 */
  award: { line: `${circle(12, 8.5, 6)}M8.3 13.5L7 21.5l5-2.8 5 2.8-1.3-8`, soft: circle(12, 8.5, 6) },
  /** 기록: 학생 카드 */
  student: { line: `${box(2.5, 4.5, 19, 15, 2.5)}M5.8 16c.4-1.9 1.5-2.7 3-2.7s2.6.8 3 2.7M15 9.5h3M15 13.5h3`, soft: box(2.5, 4.5, 19, 15, 2.5), solid: circle(8.8, 9.6, 2) },
  /** 채점: 동그라미 속 체크 */
  marked: { line: `${circle(12, 12, 9)}M7.8 12.3l3 3 5.6-6`, soft: circle(12, 12, 9) },
  /** 문서: 귀 접힌 종이 */
  page: { line: `${PAGE}M14 3v5h5M9 13h6M9 17h4`, soft: PAGE },
  /** 문서 점검: 종이를 보는 돋보기 */
  inspect: { line: `M9.5 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v3M8 7.5h5${circle(14.8, 14.8, 4)}M17.8 17.8l3.7 3.7`, soft: circle(14.8, 14.8, 4) },
  /** 활동: 할 일 목록 */
  checklist: { line: "M3 6.3l2 2 3.8-4M3 16.8l2 2 3.8-4M13 6.5h8M13 17h8" },
  /** 응답: 줄 위에 쓰는 연필 */
  write: { line: `${PENCIL}M13.5 20.5H21`, soft: PENCIL },
  /** 양식: 채울 칸과 글자 자리 */
  fields: { line: `${box(3, 4, 18, 6, 2)}${box(3, 14, 9.5, 6, 2)}M18 13.5v7M16 13.5h4M16 20.5h4`, soft: box(3, 4, 18, 6, 2) },
  /** 발표: 막대그래프가 있는 화면 */
  screen: { line: "M2.5 4h19M4.5 4v9.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V4M12 15.5v2.5M8 21.5l4-3.5 4 3.5M9 11.7V10M12 11.7V7.5M15 11.7V9", soft: "M4.5 4v9.5a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V4z" },
  /** 시트: 머리줄 있는 표 */
  table: { line: `${box(3, 4, 18, 16, 2.5)}M3 9.5h18M3 14.7h18M9.5 9.5V20`, soft: "M3 9.5v-3A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v3z" },
  /** 홈페이지: 지구 */
  globe: { line: `${circle(12, 12, 9)}M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z`, soft: circle(12, 12, 9) },
  /** 내 스킬: 별을 넣어 둔 책갈피 */
  saved: { line: "M7 3h10a2 2 0 0 1 2 2v16l-7-4.5L5 21V5a2 2 0 0 1 2-2z", soft: "M7 3h10a2 2 0 0 1 2 2v16l-7-4.5L5 21V5a2 2 0 0 1 2-2z", solid: "M12 5.6l1.2 2.7 2.7 1.2-2.7 1.2-1.2 2.7-1.2-2.7-2.7-1.2 2.7-1.2z" },
  /** 일정: 달력 */
  schedule: { line: `${box(3, 5, 18, 16, 2.5)}M3 10.5h18M8 2.5V7M16 2.5V7`, soft: "M3 10.5v-3A2.5 2.5 0 0 1 5.5 5h13A2.5 2.5 0 0 1 21 7.5v3z" },
} satisfies Record<string, TShape>;
