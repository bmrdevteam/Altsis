/**
 * 연결이 끊긴 턴의 답을 대화 기록에서 찾는다.
 *
 * 2026-12-11 5차 측정: 긴 표·양식을 쓰는 동안 연결이 끊겨 화면은 network error와 [다시 시도]만 보였는데,
 * 서버는 답을 끝내 저장해 두었다. 사용자는 실패로 알고 다시 보내 같은 일이 두 번 실행됐다.
 * 화면은 실패를 보이기 전에 서버가 그 턴을 끝냈는지 기록에서 기다려 본다.
 */

export type StoredTurnRow = { role: "user" | "assistant"; content?: string } & Record<string, unknown>;

export type TurnState = { messages: StoredTurnRow[]; status?: string };

const same = (a?: string, b?: string) => String(a || "").trim() === String(b || "").trim();

/**
 * 보낸 말 뒤에 붙은 답. 아직 없으면 null.
 * 서버는 턴을 시작할 때 사용자 말을, 끝낼 때 답을 저장한다. 같은 말을 다시 보냈을 수 있으니 마지막 것을 본다.
 */
export const answerAfter = (rows: StoredTurnRow[], sentMessage: string): StoredTurnRow | null => {
  let userIndex = -1;
  rows.forEach((row, index) => {
    if (row.role === "user" && same(row.content, sentMessage)) userIndex = index;
  });
  if (userIndex < 0) return null;
  return rows.slice(userIndex + 1).find((row) => row.role === "assistant") || null;
};

/**
 * 답이 저장될 때까지 기다린다. 서버가 그 턴을 오류로 끝냈거나 시간이 다 되면 row 없이 돌려준다.
 * @param load 대화 기록과 상태를 읽는 함수
 */
export const waitForTurnAnswer = async (
  load: () => Promise<TurnState | null>,
  sentMessage: string,
  {
    tries = 45,
    intervalMs = 4000,
    sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  }: { tries?: number; intervalMs?: number; sleep?: (ms: number) => Promise<void> } = {}
): Promise<{ row: StoredTurnRow | null; failed: boolean }> => {
  for (let i = 0; i < tries; i += 1) {
    let state: TurnState | null = null;
    try {
      state = await load();
    } catch {
      state = null;
    }
    if (state) {
      const row = answerAfter(state.messages || [], sentMessage);
      if (row) return { row, failed: false };
      // 답 없이 작업 중이 아니면 서버가 그 턴을 오류로 끝낸 것이다.
      if (state.status && state.status !== "working") return { row: null, failed: true };
    }
    await sleep(intervalMs);
  }
  return { row: null, failed: false };
};
