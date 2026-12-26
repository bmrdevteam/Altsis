/**
 * 한글처럼 조합해 쓰는 글자를 치다가 누른 Enter는 그 글자를 끝맺는 키이지 「보내기」가 아니다.
 * 크롬·사파리는 이때 Enter를 두 번 알린다. 첫 번째(조합 중)에 보내기가 돌면 입력 칸이 비워진 뒤 조합하던 끝 글자가 다시 들어오고,
 * 두 번째 Enter가 그 한 글자를 새 요청으로 보낸다(2026-12-26: 「…발표 자료」가 「료」로 바뀌어 발표 스킬이 주제를 되물었다).
 *
 * 입력 칸마다 확인하면 새로 만든 칸에서 또 빠지므로, 조합 중인 Enter를 화면 전체에서 한 번 거른다.
 * 글을 끝맺는 일은 브라우저가 하므로 막히지 않는다. 글 편집기(contenteditable)는 스스로 다루므로 손대지 않는다.
 */
const isTextBox = (target: EventTarget | null) => target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

/** 조합 중인 키인가. 사파리는 조합을 끝낸 뒤에 알리므로 옛 번호(229)로도 본다. */
export const isComposingKey = (event: Pick<KeyboardEvent, "isComposing" | "keyCode">) => event.isComposing || event.keyCode === 229;

const skipComposingEnter = (event: KeyboardEvent) => {
  if (event.key === "Enter" && isComposingKey(event) && isTextBox(event.target)) event.stopImmediatePropagation();
};

/** 앱을 켤 때 한 번 부른다. @returns 그만두기 */
export const guardImeEnter = (view: Window = window) => {
  view.addEventListener("keydown", skipComposingEnter, true);
  return () => view.removeEventListener("keydown", skipComposingEnter, true);
};
