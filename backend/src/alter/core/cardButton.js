/**
 * 확인 카드의 단추에 보이는 이름. 이름은 화면(frontend/src/layout/navbar/alterUi/confirmLabels.ts runWord)이 정하고,
 * 여기는 그 표를 그대로 옮겨 모델에게 실제 단추 이름을 준다. 모르면 답이 화면에 없는 「저장」을 누르라고 했다.
 * 두 표와 사전(alter:card.word·card.go)이 어긋나면 __tests__/cardButton.test.js가 떨어진다. No domain imports.
 */
export const BUTTON_WORDS = {
  add: { ko: "추가", en: "Add" },
  make: { ko: "만들기", en: "Create" },
  save: { ko: "저장", en: "Save" },
  remove: { ko: "삭제", en: "Delete" },
  edit: { ko: "고치기", en: "Edit" },
  send: { ko: "보내기", en: "Send" },
  go: { ko: "진행", en: "Run" },
};

/** 도구 이름의 첫 낱말 → 단추. 한 가지 일로 말할 수 없는 도구(관리·묶음)는 「진행」이다. */
export const BUTTON_RULES = [
  [/^create_.*(calendar|event|reminder)/, "add"],
  [/^(create|make|use|copy)_/, "make"],
  [/^(save|set|change)_/, "save"],
  [/^(delete|remove)_/, "remove"],
  [/^(edit|update)_/, "edit"],
  [/^(send|submit|remind)_/, "send"],
];

/** 모델에 주는 단추 이름 한 조각: 「(카드의 단추: 「진행」, 영어 화면은 “Run”)」 */
export const buttonNote = (toolName) => {
  const word = BUTTON_WORDS[BUTTON_RULES.find(([id]) => id.test(String(toolName || "")))?.[1] || "go"];
  return `(카드의 단추: 「${word.ko}」, 영어 화면은 “${word.en}”)`;
};
