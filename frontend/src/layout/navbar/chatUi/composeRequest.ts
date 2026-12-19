/**
 * 화면 다른 곳에서 대화 입력칸에 글을 채워 달라고 부탁하는 알림.
 * 예: Alter 답의 웹 문서 카드 「고쳐 달라고 하기」가 Alter 입력칸에 "…에서 고칠 점: "을 채운다.
 * 입력칸(ChatInputBar)은 composeChannel이 같은 부탁만 받고, 받으면 글을 채운 뒤 커서를 끝에 둔다.
 */
export const COMPOSE_REQUEST_EVENT = "altsis:compose-request";

type TComposeDetail = { channel: string; text: string };

/** channel 입력칸에 text를 채워 달라고 알린다. 쓰던 글이 있으면 그 뒤에 줄을 바꿔 붙인다. */
export const requestCompose = (channel: string, text: string) => {
  if (typeof window === "undefined" || !channel || !text) return;
  window.dispatchEvent(new CustomEvent<TComposeDetail>(COMPOSE_REQUEST_EVENT, { detail: { channel, text } }));
};

/** 쓰던 글과 부탁받은 글을 합친다. 같은 글을 두 번 붙이지 않는다. */
export const mergeComposeText = (current: string, text: string) => {
  const typed = current.trimEnd();
  if (!typed) return text;
  if (typed.endsWith(text.trimEnd())) return current;
  return `${typed}\n${text}`;
};

/** channel로 온 부탁만 듣는다. 해제 함수를 돌려준다. */
export const onComposeRequest = (channel: string, handler: (text: string) => void) => {
  if (typeof window === "undefined" || !channel) return () => {};
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<TComposeDetail>).detail;
    if (detail?.channel === channel && detail.text) handler(detail.text);
  };
  window.addEventListener(COMPOSE_REQUEST_EVENT, listener);
  return () => window.removeEventListener(COMPOSE_REQUEST_EVENT, listener);
};
