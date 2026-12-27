import type { TSourceHandle } from "./SourceEditor";

/** 엔진을 받아 여는 데 걸리는 시간의 끝. 넘으면 열리지 않은 것으로 본다. */
const LIMIT_MS = 15_000;
const LOOK_MS = 100;

/** 다 열린 고치는 칸. 방금 연 화면은 엔진을 받는 중일 수 있어 기다린다. 끝내 열리지 않으면 null */
const openedEditor = async (editor: { readonly current: TSourceHandle | null }): Promise<TSourceHandle | null> => {
  const until = Date.now() + LIMIT_MS;
  const open = () => (editor.current && (editor.current.opened?.() ?? true) ? editor.current : null);
  while (!open() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
  return open();
};

export default openedEditor;
