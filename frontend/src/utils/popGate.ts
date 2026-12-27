/**
 * 브라우저의 뒤로·앞으로 가기를 라우터보다 먼저 듣는 한 곳.
 *
 * 크롬은 window의 popstate를 등록한 차례대로 부른다(capture로 등록해도 앞서지 않는다). 그래서 화면이 열릴 때 등록하면
 * 라우터가 먼저 화면을 바꿔 버린다. 앱이 시작할 때 라우터가 그려지기 전에 등록하도록 src/index.tsx가 이 파일을 가져온다.
 */

/** 떠나도 되면 null, 남기로 하면 되돌아갈 칸 수(history.go에 줄 값) */
type TGate = (event: PopStateEvent) => number | null;

const gates: TGate[] = [];
/** 남기로 해서 있던 칸으로 되돌리는 중. 이때 오는 popstate는 라우터가 몰라도 된다. */
let returning = false;

window.addEventListener("popstate", (event) => {
  if (returning) {
    returning = false;
    event.stopImmediatePropagation();
    return;
  }
  for (const gate of [...gates].reverse()) {
    const back = gate(event);
    if (back) {
      returning = true;
      event.stopImmediatePropagation();
      window.history.go(back);
      return;
    }
  }
});

/** 문지기를 세운다. 돌려주는 함수로 치운다. */
export const addPopGate = (gate: TGate) => {
  gates.push(gate);
  return () => {
    const at = gates.indexOf(gate);
    if (at >= 0) gates.splice(at, 1);
  };
};
