import i18n from "i18n";
import { studentLabelOf } from "./studentFields";
import { schoolTimeZone, zonedParts } from "i18n/schoolTime";

/**
 * 발급 정보 — 날짜·문서번호·학교 이름·서명 자리. 기록·평가처럼 표의 「데이터」 칸이 `학교//issue//date`로 읽는다.
 * 값은 서버가 만든다(backend/src/services/docIssueInfo.js). 아직 발급하지 않은 문서에는 번호와 서명이 없어 이름만 흐리게 보인다.
 */
const SECTION = "issue";
const SIGN = "sign";

/** 고를 수 있는 순서대로. 서버의 ISSUE_FIELDS와 같다. */
export const ISSUE_FIELDS = ["no", "school", "date", "dateDot", "dateEn", "year", "month", "day"] as const;
export type TIssueField = (typeof ISSUE_FIELDS)[number];

export type TIssueSignValue = { key: string; originalName: string; height?: number };

export const issueLocation = (schoolId: string, field: TIssueField) => `${schoolId}//${SECTION}//${field}`;
export const signLocation = (schoolId: string, label: string) => `${schoolId}//${SECTION}//${SIGN}//${label}`;

export type TIssueLocation = { schoolId: string; field: string; sign?: string };

export const parseIssueLocation = (location: unknown): TIssueLocation | null => {
  if (typeof location !== "string") return null;
  const [schoolId, section, field, ...rest] = location.split("//");
  if (!schoolId || section !== SECTION || !field) return null;
  return field === SIGN ? { schoolId, field, sign: rest.join("//") } : { schoolId, field };
};

const FIELD_LABEL = {
  no: "editor:issue.no",
  school: "editor:issue.school",
  date: "editor:issue.date",
  dateDot: "editor:issue.date",
  dateEn: "editor:issue.date",
  year: "editor:issue.year",
  month: "editor:issue.month",
  day: "editor:issue.day",
} as const;

export const issueFieldName = (field: TIssueField) => i18n.t(FIELD_LABEL[field]);

/** 발급 정보 자리의 화면 이름(「날짜」·「서명: 직인」). 발급 정보가 아닌 자료 경로면 undefined. */
export const issueLabelOf = (location: unknown): string | undefined => {
  const parsed = parseIssueLocation(location);
  if (!parsed) return undefined;
  if (parsed.field === SIGN) return i18n.t("editor:issue.signOf", { name: parsed.sign });
  return parsed.field in FIELD_LABEL ? issueFieldName(parsed.field as TIssueField) : parsed.field;
};

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** 오늘 발급하면 찍힐 날짜 글자. 서버의 issueDates와 같은 꼴이고, 화면 언어를 따르지 않는다. */
export const issueDateExamples = (at: Date = new Date()): Record<Exclude<TIssueField, "no" | "school">, string> => {
  const { year, month, day } = zonedParts(at, schoolTimeZone());
  return {
    date: `${year}년 ${month}월 ${day}일`,
    dateDot: `${year}. ${month}. ${day}.`,
    dateEn: `${MONTHS_EN[month - 1]} ${day}, ${year}`,
    year: String(year),
    month: String(month),
    day: String(day),
  };
};

/** 학교가 만들지 않아도 늘 있는 자리(발급 정보·학생 정보)의 이름. 기록·평가면 undefined. */
export const fixedLabelOf = (location: unknown): string | undefined => issueLabelOf(location) ?? studentLabelOf(location);

/** 데이터 연결 칸에 보일 이름: 발급 정보와 학생 정보는 그 이름, 기록·평가는 경로의 맨 끝 */
export const dataLabelOf = (location: unknown): string =>
  fixedLabelOf(location) ?? (typeof location === "string" ? location.split("//").pop() || "" : "");

export type TIssueValue =
  | { kind: "text"; text: string }
  | { kind: "sign"; sign: TIssueSignValue; issueId: string }
  /** 아직 값이 없는 자리: 발급하면 채워진다 */
  | { kind: "slot"; label: string }
  | { kind: "none" };

/**
 * 문서에 그릴 발급 정보. 발급본에 값이 없는 자리(다른 학교의 자리 등)는 비운다.
 * @returns 발급 정보 자리가 아니면 null
 */
export const readIssueValue = (dbData: any, location: unknown): TIssueValue | null => {
  const parsed = parseIssueLocation(location);
  if (!parsed) return null;
  const school = dbData?.[parsed.schoolId];
  const info = school?.issue;
  if (parsed.field === SIGN) {
    const sign = info?.[SIGN]?.[parsed.sign || ""];
    if (sign?.key && school?.issueId) return { kind: "sign", sign, issueId: school.issueId };
  } else if (typeof info?.[parsed.field] === "string") {
    return { kind: "text", text: info[parsed.field] };
  }
  return !dbData || info?.draft ? { kind: "slot", label: issueLabelOf(location) || "" } : { kind: "none" };
};
