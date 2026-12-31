/**
 * 가려진 탭에서도 쪽을 그린다. 발표자 화면은 원래 탭의 코드가 그리는데, 브라우저는 가려진 탭의
 * requestAnimationFrame을 멈춘다. 그러면 쪽 번호와 메모만 바뀌고 그림은 그대로 남는다.
 */
type TWork = () => void;

export const makeFrames = (page: Document, nextFrame: (run: TWork) => void, soon: (run: TWork) => void) => {
  let waiting: TWork[] = [];
  const flush = () => {
    const works = waiting;
    waiting = [];
    works.forEach((work) => work());
  };
  // 그리기를 기다리던 중에 가려지면 남은 것을 지금 그린다. 그러지 않으면 다시 보일 때까지 새 그리기도 막힌다.
  page.addEventListener("visibilitychange", () => {
    if (page.hidden) flush();
  });
  return (work: TWork) => {
    waiting.push(work);
    if (waiting.length === 1) (page.hidden ? soon : nextFrame)(flush);
  };
};

/** 가려진 탭의 setTimeout은 1초씩 늦어지므로 메시지로 부른다 */
export const makeSoon = () => {
  const { port1, port2 } = new MessageChannel();
  let runs: TWork[] = [];
  port1.onmessage = () => {
    const now = runs;
    runs = [];
    now.forEach((run) => run());
  };
  return (run: TWork) => {
    runs.push(run);
    port2.postMessage(null);
  };
};
