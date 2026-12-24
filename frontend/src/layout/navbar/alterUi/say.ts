/**
 * 서버가 한국어 글 옆에 덧붙인 「종류(키)와 값」을 화면 언어로 그린다(backend/src/alter/core/say.js).
 *
 * 서버 글은 Alter·저장·한국어 화면이 읽는 값이라 그대로 두고, 다른 언어 화면만 이 칸으로 그린다.
 * 키는 사전 `alter` 영역의 키다. 값에 도구 id(`tool`)가 있으면 그 언어의 도구 이름을 `title`로 끼운다.
 * 사전에 없는 키(옛 화면·새 서버)면 빈 글자를 돌려주고, 부르는 쪽이 다음 규칙으로 넘어간다.
 */
import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { DEFAULT_LOCALE } from "i18n/locale";
import { alterToolLabel } from "utils/alterToolLabel";

/** more: 이 종류의 글이 서버 글의 일부만 옮긴다(다시 읽은 값·까닭이 더 있다). check: 저장 뒤 확인되지 않은 결과. */
export type TSay = { key?: unknown; params?: unknown; more?: unknown; check?: unknown; parts?: unknown } | null | undefined;
/** 화면에 그릴 글과, 그 글이 서버 글을 다 옮기지 못했을 때 펼쳐 볼 원문(alterUi/OriginalText.tsx). */
/** open: 옮긴 글이 하나도 없어 화면 글이 안내뿐이다 — 확인 카드는 원문을 처음부터 펼쳐 보인다(무엇을 바꾸는지 모른 채 누르지 않게). */
export type TSystemParts = { text: string; original?: string; open?: boolean };

const HANGUL = /[\uAC00-\uD7A3]/;
/** 한국어 화면인가. 한국어 화면은 서버 글을 그대로 쓴다(사전을 거치지 않는다). */
export const koreanScreen = () => i18n.language === DEFAULT_LOCALE;
/** 다른 언어 화면에 그대로 두면 한국어가 보이는 글인가. */
export const hasHangul = (text: unknown) => HANGUL.test(String(text ?? ""));

/**
 * 값 이름으로 정한 날짜 칸. 서버가 한국어 날짜 글 옆에 값(ISO)으로 싣고 화면이 그 언어로 그린다.
 * `at`·`to`: 시각(날짜·요일·시:분), `until`: 끝 시각(시:분만), `day`·`dayTo`: 종일 일정의 날짜(YYYY-MM-DD, UTC 날짜 그대로).
 * 시각은 24시간으로 적는다(오전·오후 글자는 실행 환경마다 달라 쓰지 않는다).
 */
const WHEN = { year: "numeric", month: "short", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;
const DATE_PARAMS: Record<string, Intl.DateTimeFormatOptions> = {
  at: WHEN,
  to: WHEN,
  until: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  day: { year: "numeric", month: "short", day: "numeric", weekday: "short", timeZone: "UTC" },
  dayTo: { year: "numeric", month: "short", day: "numeric", weekday: "short", timeZone: "UTC" },
};
// 값이 문장부호로 끝나는데 틀이 바로 뒤에 문장부호를 또 붙이면 겹친다(「Reason for rejection: Please resubmit..」): 값의 것만 남긴다(서버 core/say.js fill과 같다).
const ENDS = /[.!?。…！？]$/;
const END_MARK = "\u0001";
const markEnds = <T extends Record<string, unknown>>(params: T): T =>
  Object.fromEntries(Object.entries(params).map(([name, value]) => [name, typeof value === "string" && ENDS.test(value.trimEnd()) ? `${value.trimEnd()}${END_MARK}` : value])) as T;
const dropDoubledEnds = (text: string) => text.replace(/\u0001[.!?。]/g, "").split(END_MARK).join("");
const shownParams = (params: Record<string, string | number>) => {
  const out = { ...params };
  for (const [name, options] of Object.entries(DATE_PARAMS)) {
    const value = params[name];
    if (typeof value === "string" && !Number.isNaN(Date.parse(value))) out[name] = new Date(value).toLocaleString(intlLocale(), options);
  }
  return out;
};

const oneText = (say: TSay): string => {
  const base = typeof say?.key === "string" ? `alter:${say.key}` : "";
  if (!base || !i18n.exists(base)) return "";
  const params = (say?.params && typeof say.params === "object" ? say.params : {}) as Record<string, string | number>;
  // 수(n)가 끼는 틀에 …One/…Many 짝이 있으면 수로 고른다(영어의 단수·복수. 한국어는 세 키가 같은 글자다 — i18n/pluralKeys.test.ts).
  const plural = typeof params.n === "number" ? `${base}${params.n === 1 ? "One" : "Many"}` : "";
  const key = plural && i18n.exists(plural) ? plural : base;
  const tool = typeof params.tool === "string" ? params.tool : "";
  // 값 가운데 「이름Say」는 고정 낱말의 열쇠(또는 값이 낀 시스템 글 { key, params })이고, 「이름Says」는 낱말 열쇠 목록이다(서버 core/say.js):
  // 「이름」 자리에 이 화면 언어의 글을 끼운다. 사전에 없는 낱말이 있으면 옮기지 못한 글이다.
  const wordParams: Record<string, string> = {};
  for (const [name, value] of Object.entries(params as Record<string, unknown>)) {
    const list = name.endsWith("Says") && typeof value === "string";
    if (!list && !name.endsWith("Say")) continue;
    const words = list ? (value as string).split(",").map((key) => oneText({ key })) : [typeof value === "string" ? oneText({ key: value }) : oneText(value as TSay)];
    if (words.some((word) => !word)) return "";
    wordParams[name.slice(0, list ? -4 : -3)] = words.join(", ");
  }
  // 수가 끼는 글의 단수·복수: 사전에 「키One」「키Many」 짝이 있으면 값 n으로 고른다(i18n/pluralKeys.test.ts와 같은 방식, 한국어는 두 글이 같다).
  const counted = typeof params.n === "number" && i18n.exists(`${key}One`) && i18n.exists(`${key}Many`) ? `${key}${params.n === 1 ? "One" : "Many"}` : key;
  return dropDoubledEnds(i18n.t(counted as "alter:say.title.batch", markEnds({ ...shownParams(params), ...wordParams, ...(tool ? { title: alterToolLabel(tool) } : {}) }) as Record<string, never>));
};

/** 조각 목록(서버 sayJoin)의 조각들. 조각이 아니면 그 하나. */
const partsOf = (say: TSay): TSay[] => (Array.isArray(say?.parts) ? (say?.parts as TSay[]) : say ? [say] : []);

/** 종류의 글(조각 목록이면 옮긴 조각을 한 칸 띄워 잇는다). 옮길 글이 하나도 없으면 빈 글자. */
export const sayText = (say: TSay): string => partsOf(say).map(oneText).filter(Boolean).join(" ");

/** 종류의 글이 서버 글을 다 옮기지 못했는가: 서버가 표시했거나(more), 이 화면의 사전에 없는 조각이 있다. */
export const sayPartial = (say: TSay): boolean => say?.more === true || partsOf(say).some((part) => !oneText(part));

/**
 * 시스템이 만든 고정 글 한 칸을 화면 언어로: 한국어 화면은 글 그대로, 다른 언어 화면은 덧붙인 종류의 글.
 * 옮길 글이 없는 한국어 글은 **감추지 않는다** — 그 언어의 안내 글(fallback)을 보이고 원문을 펼쳐 볼 수 있게 돌려준다.
 * 종류의 글이 서버 글의 일부만 옮길 때(say.more)도 원문을 함께 돌려준다. 한국어가 아닌 글은 그대로.
 * 사용자 글이 올 수 있는 칸에는 쓰지 않는다.
 */
export const systemParts = (text: unknown, say: TSay, fallback: string): TSystemParts => {
  const raw = String(text ?? "");
  if (koreanScreen() || !raw) return { text: raw };
  const said = sayText(say);
  if (said) return sayPartial(say) ? { text: said, original: raw } : { text: said };
  return hasHangul(raw) ? { text: fallback, original: raw, open: true } : { text: raw };
};
