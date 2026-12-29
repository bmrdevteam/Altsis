/**
 * 같은 열쇠의 일을 부른 차례대로 하나씩 한다. 다른 열쇠끼리는 기다리지 않는다.
 * 평가 저장은 서버가 수강 한 건의 평가를 통째로 읽어 고쳐 쓰므로, 같은 학생의 저장이 겹치면 먼저 것이 사라진다.
 */
export const createKeyedQueue = () => {
  const tails = new Map<string, Promise<unknown>>();
  return <T>(key: string, job: () => Promise<T>): Promise<T> => {
    const run = (tails.get(key) ?? Promise.resolve()).then(job);
    // 앞의 일이 실패해도 다음 일은 한다. 실패는 부른 곳이 run으로 받는다.
    const tail = run.catch(() => undefined).then(() => {
      if (tails.get(key) === tail) tails.delete(key);
    });
    tails.set(key, tail);
    return run;
  };
};
