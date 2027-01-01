/**
 * 목표 항목의 화면 이름·값.
 *
 * 항목 id(`enrolled:총 학점`, `board:전체 할 일`)와 요약 값(「2학점」)은 저장·비교·서버·Alter가 함께 쓰는
 * 한국어 그대로다(utils/computeCourseSummaries.ts, goalItemCatalog.ts, backend goalDisplayCatalog.js).
 * 여기서는 그 값을 건드리지 않고 **화면에 그리는 자리에서만** 화면 언어의 글로 바꾼다.
 * 학교가 만든 항목(평가 항목·기록 양식·보드 활동 이름)은 모르는 이름이라 있는 그대로 보인다.
 */
import i18n from "i18n";

/** 정해진 항목의 id 뒷부분(대개 한국어 이름과 같다) → 사전 키 */
const ITEM_KEY = {
  "수강 과목": "courses",
  "총 학점": "credits",
  최대: "max",
  최소: "min",
  "주간 수업 시수": "slots",
  "개설 수업": "created",
  "담당 수업": "mentoring",
  "총 수강생": "students",
  "총 정원": "capacity",
  "승인 완료": "confirmed",
  "전체 할 일": "required",
} as const;

/** 섹션마다 정해진 항목. 이 밖의 id는 학교가 만든 항목이다. */
const SECTION_ITEMS: Record<string, readonly (keyof typeof ITEM_KEY)[]> = {
  enrolled: ["수강 과목", "총 학점", "최대", "최소", "주간 수업 시수"],
  created: ["개설 수업", "총 학점", "총 수강생", "총 정원", "승인 완료"],
  mentoring: ["담당 수업", "총 학점", "총 수강생", "총 정원", "승인 완료"],
  board: ["전체 할 일"],
};

const BY_ID = new Map<string, keyof typeof ITEM_KEY>(
  Object.entries(SECTION_ITEMS).flatMap(([section, names]) =>
    names.map((name) => [`${section}:${name}`, name] as [string, keyof typeof ITEM_KEY])
  )
);

const isItemName = (name: string): name is keyof typeof ITEM_KEY =>
  Object.prototype.hasOwnProperty.call(ITEM_KEY, name);

/** 이름 없는 보드 활동에 붙이는 이름(computeBoardSummary·boardFormItems의 「양식」) */
const FORM_FALLBACK = "양식";

/**
 * 항목 id(또는 정해진 한국어 이름)를 화면 이름으로.
 * `name`은 그 항목의 지금 이름으로, 모르는 id일 때 그대로 보인다(없으면 넘긴 글 그대로).
 */
export const goalItemLabel = (idOrKoName: string, name?: string): string => {
  const known = BY_ID.get(idOrKoName) ?? (name === undefined && isItemName(idOrKoName) ? idOrKoName : null);
  if (known) return i18n.t(`pages:goals.item.${ITEM_KEY[known]}`);
  if (idOrKoName.startsWith("board:form:") && name === FORM_FALLBACK) return i18n.t("pages:goals.item.form");
  return name ?? idOrKoName;
};

const SECTION_KEYS = ["enrolled", "created", "mentoring", "archive", "board"] as const;

/** 섹션 키를 화면 이름으로. 모르는 키는 넘긴 이름 그대로. */
export const goalSectionLabel = (sectionKey: string, title?: string): string => {
  const key = SECTION_KEYS.find((k) => k === sectionKey);
  return key ? i18n.t(`pages:goals.sec.${key}`) : title ?? sectionKey;
};

/** 사이드바 항목의 이름. 이름이 겹치면(개설·담당 수업의 「총 학점」) 묶음 이름을 앞에 붙인다(#2633). */
export const goalChipLabels = (chips: { id: string; label: string }[]): Map<string, string> => {
  const names = chips.map((c) => ({ id: c.id, name: goalItemLabel(c.id, c.label) }));
  return new Map(
    names.map(({ id, name }) => {
      const twin = names.some((other) => other.id !== id && other.name === name);
      const section = SECTION_KEYS.find((key) => id.startsWith(`${key}:`));
      return [id, twin && section ? `${goalSectionLabel(section)} · ${name}` : name] as [string, string];
    })
  );
};

/** 요약 값의 단위 글(「3과목」「2학점」) → 사전 키 */
const UNIT_KEY = { 과목: "courses", 학점: "credits", 시수: "slots", 개: "count", 명: "people", 건: "entries" } as const;
/** 「숫자 + 단위」 꼴. 단위 글자는 정규식에 적지 않고 위 표에서 찾는다. */
const NUMBER_THEN_UNIT = /^(-?\d+(?:\.\d+)?)(\D+)$/;
const WORD_KEY = { 입력됨: "filled", 미입력: "empty" } as const;

/**
 * 요약 값(「2학점」「입력됨」)을 화면 언어의 글로. 숫자만 있거나 `3/5` 같은 값, 모르는 글은 그대로.
 * 값 자체는 parseSummaryCurrent가 다시 읽으므로 바꾸지 않고, 그릴 때만 이 함수를 거친다.
 */
export const goalItemValue = (value: string): string => {
  const unit = NUMBER_THEN_UNIT.exec(value);
  if (unit && Object.prototype.hasOwnProperty.call(UNIT_KEY, unit[2])) {
    return i18n.t(`pages:goals.unit.${UNIT_KEY[unit[2] as keyof typeof UNIT_KEY]}${Number(unit[1]) === 1 ? "One" : "Many"}`, { n: unit[1] });
  }
  if (Object.prototype.hasOwnProperty.call(WORD_KEY, value)) {
    return i18n.t(`pages:goals.value.${WORD_KEY[value as keyof typeof WORD_KEY]}`);
  }
  return value;
};
