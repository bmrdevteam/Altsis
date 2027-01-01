/**
 * 쓰는 중인 답 글이 쌓이는 곳(서버 이벤트 delta).
 *
 * 글은 1초에 여러 번 온다. 패널 상태에 두면 그때마다 대화 전체를 다시 그리므로, 따로 두고 LiveTurn만 다시 그린다.
 * 턴이 끝나면 take로 비운다. take는 알리지 않는다: 끝난 답이 화면에 들어오는 그 그림에서 함께 바뀌어야 글이 깜빡이지 않는다.
 */
export type TLiveTurn = {
  begin: () => void;
  /** 받은 글을 잇는다. reset이면 앞에 받은 글을 버린다(답이 아니었다) */
  append: (text: string, reset?: boolean) => void;
  /** 받은 글을 가져가고 비운다. drawn: 그중 화면에 그린 데까지 */
  take: () => { text: string; drawn: string };
  text: () => string;
  /** 화면에 그린 글자 수(다른 대화를 보고 돌아와도 처음부터 다시 쓰지 않는다) */
  drawn: () => number;
  setDrawn: (count: number) => void;
  /** 턴을 시작한 때. 답이 들어와 끝났으면 0 */
  since: () => number;
  subscribe: (listener: () => void) => () => void;
};

export const createLiveTurn = (): TLiveTurn => {
  let text = "";
  let drawn = 0;
  let since = 0;
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((listener) => listener());
  return {
    begin: () => {
      text = "";
      drawn = 0;
      since = Date.now();
      tell();
    },
    append: (more, reset) => {
      if (!more && !reset) return;
      if (reset) {
        text = "";
        drawn = 0;
      }
      text += more;
      tell();
    },
    take: () => {
      const out = { text, drawn: text.slice(0, drawn) };
      text = "";
      drawn = 0;
      since = 0;
      return out;
    },
    text: () => text,
    drawn: () => drawn,
    setDrawn: (count) => {
      drawn = count;
    },
    since: () => since,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
};
