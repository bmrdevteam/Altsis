/**
 * 앞선 실행이 끝나기 전에는 다시 시작하지 않는 실행기를 만든다.
 * 호출은 기다리지 않고 바로 돌아온다. 시작했으면 true, 건너뛰었으면 false.
 * 실패는 onError 로 넘기고, 다음 호출을 막지 않는다.
 *
 * @param {() => unknown} task
 * @param {(err: Error) => void} [onError]
 * @returns {() => boolean}
 */
export const createNonOverlappingRunner = (task, onError = () => {}) => {
  let running = false;
  return () => {
    if (running) return false;
    running = true;
    Promise.resolve()
      .then(task)
      .catch(onError)
      .finally(() => {
        running = false;
      });
    return true;
  };
};
