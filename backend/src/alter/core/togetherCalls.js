/**
 * 한 답에서 함께 부른 느린 읽기 도구를 동시에 시작한다. No domain imports.
 *
 * 모델이 web_search를 세 번 함께 불러도 실행 고리가 하나씩 돌려 조사 한 번이 77초 걸렸다(2026-12-26 web2 측정).
 * 결과를 받아 기록하는 차례는 전과 같다. 먼저 시작만 해 두고, 고리가 그 호출에 닿으면 끝나기를 기다린다.
 * 정의에 together: true인 읽기 도구만 한다. 서로의 결과를 보지 않고, 부르는 차례가 달라도 뜻이 같은 도구다.
 */

/**
 * @param {Map<string, { together?: boolean, readOnly?: boolean, execute: Function }>} byName
 * @param {{ ctx: unknown, clean: (args: object) => object, keyOf: (value: unknown) => string, done: Set<string> }} how done: 이미 읽은 호출(다시 돌리지 않음)
 */
export const createTogether = (byName, { ctx, clean, keyOf, done }) => {
  const started = new Map();
  return {
    /** calls[at]부터 이어진 같은 성격의 호출을 한꺼번에 시작한다. 하나뿐이면 아무것도 하지 않는다. */
    start(calls, at) {
      if (started.has(calls[at])) return;
      const end = calls.findIndex((call, i) => i >= at && !(byName.get(call.name)?.together && byName.get(call.name).readOnly));
      const run = calls.slice(at, end < 0 ? undefined : end);
      if (run.length < 2) return;
      const seen = new Set(done);
      for (const call of run) {
        const args = clean(call.arguments || {});
        const key = `${call.name}:${keyOf(args)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const result = Promise.resolve().then(() => byName.get(call.name).execute(ctx, args));
        result.catch(() => {}); // 실패는 고리가 기다릴 때 받는다. 그 전에 「처리 안 된 거절」로 서버가 멈추지 않게.
        started.set(call, result);
      }
    },
    /** 먼저 시작한 호출이면 그 결과, 아니면 undefined. */
    take: (call) => started.get(call),
  };
};
