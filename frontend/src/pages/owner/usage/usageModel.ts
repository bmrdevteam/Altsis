/** 소유자 「사용량」의 값과 셈. 값은 backend/src/services/usage/report.js가 준다. */
import { intlLocale } from "i18n/format";
import { tokensToAlts } from "pages/owner/academies/tab/Plans/planPricing";

/** used가 null이면 재지 않은 것, limit이 null이면 상한이 없는 것 */
export type TAmount = { used: number | null; limit: number | null };

export const RESOURCES = ["seats", "storage", "files", "ai", "mcp"] as const;
export type TResource = (typeof RESOURCES)[number];

export const VISITORS = ["person", "ai", "search", "other"] as const;
export type TVisits = Record<(typeof VISITORS)[number], number>;

export type TUsageAcademy = { academyId: string; academyName: string; visits: TVisits | null } & Record<TResource, TAmount>;
export type TBot = { name: string; purpose: "training" | "aiSearch" | "asked" | "search"; count: number };
export type TUsageReport = {
  month: string;
  firstMonth: string;
  academies: TUsageAcademy[];
  /** 읽지 못한 아카데미의 이름 */
  failed: string[];
  unknownVisits: TVisits | null;
  bots: TBot[];
};

export type TLevel = "ok" | "near" | "over";
const NEAR = 0.8;

export const ratioOf = ({ used, limit }: TAmount) => (used == null || !limit ? null : used / limit);

/** 사용자는 자리를 맞춰 사므로 늘 가득에 가깝다. 넘었을 때만 알린다. */
export const levelOf = (resource: TResource, amount: TAmount): TLevel => {
  const ratio = ratioOf(amount) ?? 0;
  if (ratio > 1) return "over";
  return ratio >= NEAR && resource !== "seats" ? "near" : "ok";
};

const LEVELS: TLevel[] = ["ok", "near", "over"];

/** 아카데미의 상태는 가장 급한 칸을 따른다 */
export const academyLevel = (academy: TUsageAcademy): TLevel =>
  LEVELS[Math.max(...RESOURCES.map((resource) => LEVELS.indexOf(levelOf(resource, academy[resource]))))];

const highest = (academy: TUsageAcademy) =>
  Math.max(...RESOURCES.filter((resource) => resource !== "seats").map((resource) => ratioOf(academy[resource]) ?? 0));

/** 상한에 가까운 아카데미부터 */
export const byUrgency = (academies: TUsageAcademy[]) =>
  [...academies].sort(
    (a, b) =>
      LEVELS.indexOf(academyLevel(b)) - LEVELS.indexOf(academyLevel(a)) ||
      highest(b) - highest(a) ||
      a.academyName.localeCompare(b.academyName)
  );

export const visitTotal = (visits: TVisits | null) => (visits ? VISITORS.reduce((sum, key) => sum + visits[key], 0) : 0);

export const byVisits = (academies: TUsageAcademy[]) => [...academies].sort((a, b) => visitTotal(b.visits) - visitTotal(a.visits));

export const sumVisits = (list: (TVisits | null)[]): TVisits =>
  list.reduce<TVisits>(
    (sum, visits) => (visits ? { person: sum.person + visits.person, ai: sum.ai + visits.ai, search: sum.search + visits.search, other: sum.other + visits.other } : sum),
    { person: 0, ai: 0, search: 0, other: 0 }
  );

/** 아무 데서도 재지 않은 것의 합은 0이 아니라 없음이다 */
export const sumUsed = (academies: TUsageAcademy[], resource: TResource): number | null => {
  const measured = academies.map((academy) => academy[resource].used).filter((used): used is number => used != null);
  return measured.length ? measured.reduce((sum, used) => sum + used, 0) : null;
};

/** 1만부터는 「23.1만」처럼 세 자리로 줄여 적는다. 상한 1만을 조금 넘은 것이 「1만」으로 보이지 않게 자리 수로 맞춘다. */
export const shortCount = (count: number) =>
  count < 10_000
    ? Math.round(count).toLocaleString(intlLocale())
    : count.toLocaleString(intlLocale(), { notation: "compact", maximumSignificantDigits: 3 });

const BYTE_UNITS = ["B", "KB", "MB", "GB", "TB"];

const splitBytes = (bytes: number) => {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return { text: value.toLocaleString(intlLocale(), { maximumFractionDigits: value < 10 ? 1 : 0 }), unit: BYTE_UNITS[unit] };
};

/** 칸에 적을 글. 용량은 두 단위가 같으면 뒤에 한 번만 적는다: 「61 / 150GB」 */
export const amountText = (resource: TResource, { used, limit }: TAmount): { used: string; limit: string | null } => {
  if (used == null) return { used: "-", limit: null };
  if (resource === "storage" || resource === "files") {
    const [now, most] = [splitBytes(used), limit ? splitBytes(limit) : null];
    return { used: now.unit === most?.unit ? now.text : `${now.text}${now.unit}`, limit: most && `${most.text}${most.unit}` };
  }
  const count = (value: number) => shortCount(resource === "ai" ? tokensToAlts(value) : value);
  return { used: count(used), limit: limit ? count(limit) : null };
};
