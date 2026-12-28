/**
 * 확인 카드에 서버가 싣는 고정 이름(항목 이름표·덩이 제목·단추 제목)을 화면 언어로 그린다.
 *
 * 이 이름은 서버 도구가 한국어로 정한다(backend/src/alter/tools/defs/*.tool.js, tools/lib/*.js, core/cardChoice.js).
 * 카드 기록과 Alter가 읽는 글이라 서버 글은 바꾸지 않고, **화면에 그리는 자리에서만** 바꾼다.
 * - 한국어 화면: 서버가 준 글 그대로(사전을 거치지 않는다).
 * - 다른 언어 화면: 이름 전체가 대응표(serverWords.json)와 같을 때만 사전(`alter:confirm.label.*`·`confirm.title.*`)으로,
 *   카드 제목이 도구 이름표와 같으면 도구 이름 사전(`owner:audit.tool.<id>`)으로 바꾼다. 아니면 그대로.
 * - 서버가 옆에 종류와 값(`i18n`, backend/src/alter/core/say.js)을 덧붙인 칸은 그 종류의 사전 글로 그린다(값이 끼는 이름·값).
 * - 덧붙인 칸도 대응표도 없는 **시스템 글**: 카드 제목은 도구 이름으로 그린다. 요약과 주석은 누르기 전에 봐야 할 사실
 *   (되돌릴 수 없음·겹침·대상 수)이라 **감추지 않는다** — 그 언어의 안내 글 아래에 원문을 펼쳐 볼 수 있게 둔다
 *   (OriginalText.tsx). 이름표와 값은 사용자 글일 수 있어 그대로 둔다.
 * - 값(사용자 글·이름·날짜)은 건드리지 않는다. 이름표를 학교·사용자가 짓는 카드(양식 칸 이름, 학생·수업 이름이
 *   이름표 자리에 오는 도구)는 글자가 같아도 바꾸지 않는다.
 * 서버 정의의 고정 이름이 대응표에 다 있는지는 backend/src/alter/tools/__tests__/panelWords.test.js가 지킨다.
 */
import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { alterToolLabel } from "utils/alterToolLabel";
import { hasHangul, sayPartial, sayText, systemParts, type TSay, type TSystemParts } from "./say";
import words from "./serverWords.json";

const has = (table: Record<string, string>, text: string) => Object.prototype.hasOwnProperty.call(table, text);
const korean = () => i18n.language === DEFAULT_LOCALE;

/** 이름표 자리에 양식 칸·학생·수업 이름이 오는 도구. 이 카드의 이름표는 사용자 글이다. */
const USER_LABEL_TOOLS = [
  "save_syllabus_info",
  "save_student_records",
  "remove_student_records",
  "save_course_evaluations",
  "confirm_course",
  "manage_goal_display",
];
/** 같은 까닭으로 이름표를 바꾸지 않는 덩이 제목(도구가 정한 이번 일의 이름). 견주는 값이라 한국어 그대로 둔다. */
const USER_LABEL_TITLES: Record<string, string> = { 강의계획서: "create_course", "수업 승인": "confirm_course", "수업 승인 취소": "confirm_course" };

/** 한국어 도구 이름표 → 도구 id (사전 `owner:audit.tool`을 거꾸로 읽는다. 서버 label과 같은 글자다). */
const toolIdOfTitle = (title: string): string => {
  const tools = (i18n.getResourceBundle(DEFAULT_LOCALE, "owner")?.audit?.tool || {}) as Record<string, string>;
  return Object.keys(tools).find((id) => tools[id] === title) || "";
};

type TTitleSource = { i18n?: { title?: TSay } | null; skillId?: string; tool?: string } | null | undefined;

/**
 * 카드·덩이 제목. 서버가 덧붙인 종류 → 대응표의 고정 제목 → 도구 이름표 순서로 화면 언어로 바꾼다.
 * 그래도 한국어가 남으면(도구가 지은 이번 일의 이름) 그 일의 도구 이름으로 그린다. of는 그 카드나 덩이.
 */
export const confirmTitle = (title: string | undefined | null, of?: TTitleSource): string => {
  const text = String(title || "");
  if (!text || korean()) return text;
  const said = sayText(of?.i18n?.title);
  if (said) return said;
  if (has(words.confirmTitle, text)) {
    const key = words.confirmTitle[text as keyof typeof words.confirmTitle];
    return i18n.t(`alter:confirm.title.${key}` as "alter:confirm.title.syllabus");
  }
  const tool = toolIdOfTitle(text);
  if (tool) return alterToolLabel(tool, text);
  const owner = String(of?.tool || of?.skillId || "");
  return hasHangul(text) && owner && i18n.exists(`owner:audit.tool.${owner}`) ? alterToolLabel(owner) : text;
};

/**
 * 확인 카드의 실행 단추 이름(「일정 추가 진행」·"Run Add event"). 단추와, 그 단추를 누르라는 안내 줄(OutcomeLine.tsx)이
 * 이 함수 하나를 함께 쓴다 — 안내가 화면에 없는 단추를 말하지 않게(#2728).
 */
export const runButtonName = (card: ({ title?: string | null } & NonNullable<TTitleSource>) | null | undefined): string =>
  card?.title ? i18n.t("alter:card.run", { title: confirmTitle(card.title, card) }) : i18n.t("alter:card.runSkill");

/** 도구 id의 첫 낱말 → 단추에 보일 말. 한 가지 일로 말할 수 없는 도구(관리·묶음)는 「진행」이다. */
const RUN_WORDS: Array<[RegExp, "add" | "make" | "save" | "remove" | "edit" | "send"]> = [
  [/^create_.*(calendar|event|reminder)/, "add"],
  [/^(create|make|use|copy)_/, "make"],
  [/^(save|set|change)_/, "save"],
  [/^(delete|remove)_/, "remove"],
  [/^(edit|update)_/, "edit"],
  [/^(send|submit|remind)_/, "send"],
];

/**
 * 확인 카드의 단추에 보이는 짧은 말(「추가」·「삭제」). 무엇을 하는지는 바로 옆 이름에 있다.
 * 읽어 주는 이름은 runButtonName 그대로라 안내 줄과 어긋나지 않는다.
 */
export const runWord = (card: { skillId?: string } | null | undefined): string => {
  const word = RUN_WORDS.find(([id]) => id.test(String(card?.skillId || "")))?.[1];
  return i18n.t(word ? `alter:card.word.${word}` : "alter:card.go");
};

type TCardLike = { skillId?: string; title?: string } | null | undefined;

/** 이 덩이의 이름표가 사용자 글인지(양식 칸 이름 등). 묶음 카드는 덩이 제목이 그 일의 도구 이름이다. */
const userNamed = (card: TCardLike, groupTitle?: string): boolean => {
  const title = String(groupTitle || "");
  if (title && has(USER_LABEL_TITLES, title)) return true;
  if (USER_LABEL_TOOLS.includes(String(card?.skillId || ""))) return true;
  return Boolean(title) && USER_LABEL_TOOLS.includes(toolIdOfTitle(title));
};

/** 항목 이름표·고르는 칸 이름. 이름 전체가 대응표와 같을 때만 화면 언어로. */
export const confirmLabel = (label: string, card?: TCardLike, groupTitle?: string, say?: TSay): string => {
  if (korean()) return label;
  const said = sayText(say);
  if (said) return said;
  if (!has(words.confirmLabel, label) || userNamed(card, groupTitle)) return label;
  const key = words.confirmLabel[label as keyof typeof words.confirmLabel];
  return i18n.t(`alter:confirm.label.${key}` as "alter:confirm.label.title");
};

/** 항목 값. 서버가 종류를 덧붙인 고정 값(「학교 일정」 등)만 화면 언어로, 그 밖은 사용자 글일 수 있어 그대로. */
export const confirmValue = (value: string, say?: TSay): string => (korean() || sayPartial(say) ? value : sayText(say) || value);

/** 덩이 주석(겹침 같은 사실 문단). 다른 언어 화면에서 옮길 글이 없으면 안내 한 줄과 펼쳐 볼 원문을 돌려준다(감추지 않는다). */
export const confirmNote = (note: string | undefined | null, say?: TSay): TSystemParts =>
  systemParts(note, say, korean() ? "" : i18n.t("alter:confirm.koreanOnly"));

/** 카드 요약 글(표가 없는 카드에 보인다). 다른 언어 화면에서 옮길 글이 없으면 일반 문구와 펼쳐 볼 원문을 돌려준다. */
export const confirmSummary = (summary: string | undefined | null, say?: TSay): TSystemParts =>
  systemParts(summary, say, korean() ? "" : i18n.t("alter:confirm.genericSummary"));
