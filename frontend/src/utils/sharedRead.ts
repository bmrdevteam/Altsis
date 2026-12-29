/**
 * 여러 화면이 같은 읽기를 나눠 쓰는 짧은 캐시(진행 중인 요청도 함께 쓴다).
 *
 * 무효로 만든 뒤에 도착한 옛 요청의 값은 담지 않는다: 저장 전에 떠난 읽기가 저장 뒤 읽기보다 늦게 오면
 * 옛 수가 TTL 동안 다시 보였다(#2751). 목표·할 일·수업 할 일이 이 하나를 쓴다.
 */
export const createSharedRead = <T>(ttlMs = 30_000) => {
  const results = new Map<string, { at: number; data: T }>();
  const inflight = new Map<string, Promise<T>>();

  const read = (key: string, fetcher: () => Promise<T>): Promise<T> => {
    const hit = results.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return Promise.resolve(hit.data);
    const pending = inflight.get(key);
    if (pending) return pending;

    // 아직 이 요청이 그 열쇠의 진행 중인 요청일 때만 결과를 담고 자리를 비운다.
    const settle = (store?: () => void) => {
      if (inflight.get(key) !== promise) return;
      inflight.delete(key);
      store?.();
    };
    const promise: Promise<T> = fetcher().then(
      (data) => {
        settle(() => results.set(key, { at: Date.now(), data }));
        return data;
      },
      (err) => {
        settle();
        throw err;
      }
    );
    inflight.set(key, promise);
    return promise;
  };

  /** 열쇠를 안 주면 모두 비운다. */
  const invalidate = (key?: string) => {
    if (key) {
      results.delete(key);
      inflight.delete(key);
    } else {
      results.clear();
      inflight.clear();
    }
  };

  return { read, invalidate };
};
