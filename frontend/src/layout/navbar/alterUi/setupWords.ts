import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import words from "./serverWords.json";
/**
 * 설정에 저장된 말을 화면에 보일 쉬운 말로 바꾼다. 저장 값(서버가 허용하는 표시값)은 그대로 두고
 * 보일 때만 바꾸므로, 이미 저장된 대화의 설정도 같은 말로 보인다(시안 E: 안쪽 말 쓰지 않기).
 */
const PLAIN = {
  다듬기: "draft.refine",
  "새 작성": "draft.writeNew",
  "작성 방식": "setup.word.mode",
  필드: "setup.word.fields",
} as const;
const plain = (text: string) => (Object.hasOwn(PLAIN, text) ? i18n.t(`alter:${PLAIN[text as keyof typeof PLAIN]}`) : "");

/**
 * 설정 기록에 저장된 그 밖의 고정 이름·값(「빈 칸만」「현재 학기」 등, setupCard.ts·draftUi.ts가 한국어로 저장한다).
 * 한국어 화면은 저장된 글 그대로, 다른 언어 화면에서만 글 전체가 대응표(serverWords.json의 setupWord)와 같을 때 바꾼다.
 */
const named = (text: string) =>
  i18n.language !== DEFAULT_LOCALE && Object.hasOwn(words.setupWord, text)
    ? i18n.t(`alter:setup.name.${words.setupWord[text as keyof typeof words.setupWord]}` as "alter:setup.name.yes")
    : "";

/**
 * 수가 끼는 설정 줄 조각(「항목 3」「학생 12」「지침 2」「지난 응답 4건」, draftUi.ts가 한국어로 저장한다).
 * 다른 언어 화면에서만 앞뒤 글이 대응표(serverWords.json의 setupCount)와 같고 가운데가 수일 때 바꾼다.
 */
const counted = (text: string) => {
  if (i18n.language === DEFAULT_LOCALE) return "";
  for (const { prefix, suffix, key } of words.setupCount) {
    if (!text.startsWith(prefix) || !text.endsWith(suffix)) continue;
    const n = text.slice(prefix.length, text.length - suffix.length);
    if (/^\d+$/.test(n)) return i18n.t(`alter:setup.count.${key}` as "alter:setup.count.itemCount", { n });
  }
  return "";
};

/** 값이 사용자 글(양식 칸 이름 목록)인 설정 줄. 글자가 같아도 바꾸지 않는다. */
const USER_VALUE_KEYS = ["targetFields", "contextFields", "deckMood"];

/** 정해진 이름 여럿을 「, 」로 이은 값 */
const LIST_VALUE_KEYS = ["basis", "mustHave"];

const FIELD_COUNT_PREFIX = "필드 ";

export const plainSetupWord = (word: string) => {
  const text = String(word || "").trim();
  // "필드 4" → "4칸"
  if (text.startsWith(FIELD_COUNT_PREFIX)) {
    const count = text.slice(FIELD_COUNT_PREFIX.length).trim();
    if (/^\d+$/.test(count)) return i18n.t(Number(count) === 1 ? "alter:setup.word.fieldCountOne" : "alter:setup.word.fieldCountMany", { n: count });
  }
  return plain(text) || named(text) || counted(text) || text;
};

/** 설정 한 줄의 값. 양식 칸 이름처럼 사용자가 지은 값은 그대로 둔다. */
export const setupOptionValue = ({ key = "", value }: { key?: string; value: string }) => {
  if (USER_VALUE_KEYS.includes(key)) return value;
  return LIST_VALUE_KEYS.includes(key) ? value.split(", ").map(plainSetupWord).join(", ") : plainSetupWord(value);
};

/** 설정 한 줄: "양식 응답 쓰기 · 있는 내용 다듬기 · 4칸" */
export const setupLineText = (title: string, parts: string[]) =>
  [named(String(title || "").trim()) || String(title || "").trim(), ...parts.map(plainSetupWord)].filter(Boolean).join(" · ");
