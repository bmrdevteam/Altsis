/**
 * 설정에 저장된 말을 화면에 보일 쉬운 말로 바꾼다. 저장 값(서버가 허용하는 표시값)은 그대로 두고
 * 보일 때만 바꾸므로, 이미 저장된 대화의 설정도 같은 말로 보인다(시안 E: 안쪽 말 쓰지 않기).
 */
const PLAIN: Record<string, string> = {
  다듬기: "있는 내용 다듬기",
  "새 작성": "새로 쓰기",
  "작성 방식": "쓰는 방식",
  필드: "칸 수",
};

const FIELD_COUNT_PREFIX = "필드 ";

export const plainSetupWord = (word: string) => {
  const text = String(word || "").trim();
  // "필드 4" → "4칸"
  if (text.startsWith(FIELD_COUNT_PREFIX)) {
    const count = text.slice(FIELD_COUNT_PREFIX.length).trim();
    if (/^\d+$/.test(count)) return `${count}칸`;
  }
  return PLAIN[text] || text;
};

/** 설정 한 줄: "양식 응답 쓰기 · 있는 내용 다듬기 · 4칸" */
export const setupLineText = (title: string, parts: string[]) =>
  [String(title || "").trim(), ...parts.map(plainSetupWord)].filter(Boolean).join(" · ");
