/**
 * 사용자가 이미 겪은 일의 기록이라고 말했는가. No domain imports.
 * 12월에 「우리 반이 나비를 기른 기록이야. 4월 12일 알을 봄」이라 주면 가까운 해(다음 4월)로 보아, 아직 오지 않은
 * 「2027년 4월 12일(월)」을 문서마다 코드가 붙였다(2026-12-28 chain2 ch-16d).
 * 회의·계획의 기록에는 앞으로 할 날짜가 적히므로 세지 않는다.
 */
import { nearDates } from "./dateYear.js";
import { recordedDays } from "./recordedDays.js";

const TRIPLE = /(\p{L}+)\s+(?=(\p{L}+)\s+(\p{L}+))/gu;
const RECORD = "기록";
const MEETING = "회의";
const PLAN = "계획";
const FIRST = 0xac00;
const FINALS = 28;
const N_FINAL = 4;
/**
 * 꾸밈말 앞에 오는 「…을·…를·…가」. 받침만 보면 「화면·시간·개인·사진 기록」도 겪은 일이 된다. 앞 초안에 늘 붙는
 * 「이 대괄호 줄은 화면 기록이라」 때문에 이어지는 대화마다 다음 해 날짜에 올해 요일을 적었다(2026-12-28 시험판 ch-12d).
 */
const PARTICLES = "을를가";
/** 「기른·본·관찰한」처럼 받침 ㄴ으로 끝나는 꾸밈말. */
const didIt = (word) => (word.charCodeAt(word.length - 1) - FIRST) % FINALS === N_FINAL;

/** 이미 겪은 일의 기록을 준다고 말했는가(「우리가 관찰한 기록이야」). */
export const tellsPastRecord = (said) => {
  const text = String(said || "");
  return !text.includes(MEETING) && !text.includes(PLAN) && [...text.matchAll(TRIPLE)].some(([, who, did, what]) => what.startsWith(RECORD) && what.length <= RECORD.length + 3 && didIt(did) && PARTICLES.includes(who.at(-1)));
};

/** 해 없는 날짜가 앞으로 올 날로 풀리는데 지난 일의 기록이면 지난 그 날짜의 해, 아니면 0. */
export const pastRecordYear = (said, { month, day }, today) => {
  if (!tellsPastRecord(said) && !recordedDays(said).has(`${month}-${day}`)) return 0;
  const near = nearDates({ month, day }, today);
  if (!(near[0] > today)) return 0;
  const past = near.find((t) => t <= today);
  return past == null ? 0 : new Date(past).getUTCFullYear();
};
