import { taskProgress, type TAlterTask } from "./taskApi";
import { resumeLabel } from "./useConfirmationResume";
import { tasksRefreshKey } from "./OpenTasksChip";

const task = (statuses: string[]): TAlterTask => ({
  id: "t1",
  cardId: "c1",
  conversationId: "conv-1",
  title: "공지 올리고 공개로 바꿔 줘",
  state: "open",
  updatedAt: "",
  steps: statuses.map((status, i) => ({ n: i + 1, purpose: `단계 ${i + 1}`, status: status as "pending" })),
  lines: [],
});

describe("진행 중 작업(#877)", () => {
  test("완료 수와 다음 단계를 센다", () => {
    expect(taskProgress(task(["done", "pending", "pending"]))).toEqual({
      done: 1,
      total: 3,
      next: expect.objectContaining({ n: 2, purpose: "단계 2" }),
      awaiting: null,
    });
    expect(taskProgress(task(["done", "skipped"])).next).toBeNull();
  });

  test("이어 하기 말풍선은 카드 뒤 이어 하기와 같은 글이다", () => {
    const { next, total } = taskProgress(task(["done", "pending"]));
    expect(resumeLabel(next!.purpose, next!.n, total)).toBe("남은 단계 이어 하기 2/2: 단계 2");
  });

  test("앞 단계가 확인 카드를 기다리면 다음 단계를 잇지 않고 그 단계를 알린다", () => {
    const { next, awaiting, done } = taskProgress(task(["done", "awaiting", "pending"]));
    expect(next).toBeNull();
    expect(awaiting).toMatchObject({ n: 2 });
    expect(done).toBe(1);
  });
});


describe("첫 확인 카드와 칩 갱신(#877 재검증)", () => {
  test("첫 확인 카드를 누른 단계도 완료로 센다", () => {
    const progress = taskProgress({
      ...task([]),
      steps: [
        { n: 0, purpose: "처음 확인 카드", status: "done" },
        { n: 1, purpose: "제목 바꾸기", status: "awaiting" },
      ],
    });
    expect(progress).toMatchObject({ done: 1, total: 2, next: null });
    expect(progress.awaiting?.n).toBe(1);
  });

  test("카드를 누르거나 취소하면 다시 읽을 키가 바뀐다", () => {
    const before = tasksRefreshKey([{ confirmation: { id: "a", status: "pending" } }, { confirmation: null }]);
    const after = tasksRefreshKey([{ confirmation: { id: "a", status: "cancelled" } }, { confirmation: null }]);
    expect(before).not.toBe(after);
  });
});
