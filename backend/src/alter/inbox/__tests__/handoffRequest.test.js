/**
 * 작업 전에 고른 맡기기의 요청 글: Alter가 되묻던 말을 거슬러 처음 요청까지 싣고, 끝난 일(초안·확인 카드)과
 * 긴 답에서는 멈춘다. 기록의 표시는 화면(alterUi/historyForSkill.ts)이 쓰는 그대로다.
 */
import { handoffRequest, isAsking, QUESTION_MAX } from "../handoffRequest.js";

const user = (content) => ({ role: "user", content });
const alter = (content) => ({ role: "assistant", content });

describe("handoffRequest", () => {
  test("walks back through the ask card and a plain question to the first request (screenshot flow)", () => {
    const history = [
      user("새 문서를 만들고 싶어요"),
      alter("어떤 것을 만들까요?\n[보인 보기] 글 문서 / 보드에 올릴 글 / 보드 활동"),
      user("글 문서"),
      alter("문서 종류, 주제와 내용, 날짜·장소·대상을 알려 주세요."),
    ];
    const text = handoffRequest("가정통신문, 12월 26일 체험학습 안내, 2학년 학부모", history);
    expect(text.split("\n")).toEqual([
      "새 문서를 만들고 싶어요",
      "(Alter가 물음: 어떤 것을 만들까요? 보기: 글 문서 / 보드에 올릴 글 / 보드 활동)",
      "글 문서",
      "(Alter가 물음: 문서 종류, 주제와 내용, 날짜·장소·대상을 알려 주세요.)",
      "가정통신문, 12월 26일 체험학습 안내, 2학년 학부모",
    ]);
  });

  test("stops at a finished draft, a card line and a long answer", () => {
    expect(isAsking("안내문을 썼어요.\n\n[작성한 문서「안내」. 사용자 화면의 카드에 있는 버튼: 받기]")).toBe(false);
    expect(isAsking("[확인 카드: 사용자가 눌러 반영함] 활동을 만들었어요.")).toBe(false);
    expect(isAsking("가".repeat(QUESTION_MAX + 1))).toBe(false);
    expect(isAsking("가".repeat(QUESTION_MAX + 1) + "\n[보인 보기] 가 / 나")).toBe(true);
    const history = [user("어제 일"), alter("안내문을 썼어요.\n\n[작성한 문서「안내」]"), user("퀴즈 만들고 싶어요"), alter("몇 문항으로 할까요?")];
    expect(handoffRequest("5문항", history)).toBe("퀴즈 만들고 싶어요\n(Alter가 물음: 몇 문항으로 할까요?)\n5문항");
  });

  test("with no history it is the message itself; empty stays empty", () => {
    expect(handoffRequest("수학여행 안내문 써 줘", [])).toBe("수학여행 안내문 써 줘");
    expect(handoffRequest("  ", undefined)).toBe("");
  });

  test("a long thread keeps the first request and the latest words", () => {
    const history = [user("처음 요청"), alter("무엇을 쓸까요?")];
    const text = handoffRequest("끝".repeat(2500), history);
    expect(text.length).toBeLessThanOrEqual(2000);
    expect(text.startsWith("처음 요청")).toBe(true);
    expect(text.endsWith("끝")).toBe(true);
  });
});
