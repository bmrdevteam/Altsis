import { taskProgress, type TAlterTask } from "./taskApi";
import { resumeLabel } from "./useConfirmationResume";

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
    });
    expect(taskProgress(task(["done", "skipped"])).next).toBeNull();
  });

  test("이어 하기 말풍선은 카드 뒤 이어 하기와 같은 글이다", () => {
    const { next, total } = taskProgress(task(["done", "pending"]));
    expect(resumeLabel(next!.purpose, next!.n, total)).toBe("남은 단계 이어 하기 2/2: 단계 2");
  });
});
