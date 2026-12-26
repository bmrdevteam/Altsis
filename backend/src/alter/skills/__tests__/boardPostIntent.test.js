import useSkill, { BOARD_POST_IS_WRITE_POST } from "../../tools/defs/useSkill.tool.js";
import writeDocument, { BOARD_POST_NOT_DOCUMENT } from "../../tools/defs/writeDocument.tool.js";
import { bundlesScheduleWork, matchDispatchIntent, postsToBoard, requestPart } from "../../routing/rules/intent.js";

describe("게시판에 써 달라는 말(#844)", () => {
  it("규칙으로 문서 초안에 넘기지 않는다", () => {
    expect(postsToBoard("[Muse 시험] 흐름 공지를 게시판에 써줘")).toBe(true);
    expect(matchDispatchIntent("[Muse 시험] 흐름 공지를 게시판에 써줘")).toBe(null);
    expect(matchDispatchIntent("공지 초안 작성해 줘")).toBe("document-draft");
  });

  it("모델이 문서 초안을 골라도 보드 글쓰기로 돌려보낸다", async () => {
    const dispatch = jest.fn();
    const ctx = { message: "[Muse 시험] 흐름 공지를 게시판에 써줘", skillGate: { dispatch }, academyId: "a" };
    const out = await useSkill.handler(ctx, { skillId: "document-draft", request: "흐름 공지" });
    expect(out).toMatchObject({ summary: BOARD_POST_IS_WRITE_POST, redo: true, redoWith: "write_post" });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("보드 글 편집 화면에서 그 글을 채우는 것은 그대로 둔다", async () => {
    const ctx = { message: "이 게시글 공지로 써 줘", skillGate: {}, academyId: "a", pageContext: { pageType: "document" } };
    const out = await useSkill.handler(ctx, { skillId: "document-draft", request: "공지" }).catch(() => ({}));
    expect(out.summary).not.toBe(BOARD_POST_IS_WRITE_POST);
  });
});

describe("게시판에 써 달라는 말을 일반 문서로 쓰지 않기(#844 재테스트)", () => {
  const args = { title: "흐름 공지 안내", content: "흐름 공지입니다." };
  it("보드 글쓰기 도구가 있는 턴에는 write_post로 돌려보낸다", async () => {
    for (const pageType of ["calendar", "board"]) {
      const ctx = { userMessage: "[Muse 시험] 흐름 공지를 게시판에 써줘", deps: { boardWork: true, work: ["board"] }, pageContext: { pageType } };
      const out = await writeDocument.handler(ctx, args);
      expect(out).toMatchObject({ summary: BOARD_POST_NOT_DOCUMENT, redo: true, redoWith: "write_post" });
      expect(out.draft).toBeUndefined();
    }
  });

  it("보드 글쓰기 도구가 없거나 게시판을 말하지 않으면 문서를 쓴다", async () => {
    const noBoard = await writeDocument.handler(
      { userMessage: "흐름 공지를 게시판에 써줘", deps: { boardWork: false } },
      args
    );
    expect(noBoard.draft.kind).toBe("document");
    const plain = await writeDocument.handler({ userMessage: "흐름 공지 안내문 써줘", deps: { work: ["board"] } }, args);
    expect(plain.draft.kind).toBe("document");
  });
});

describe("일정 만들기와 글쓰기를 한 번에(#849)", () => {
  it("시각이 없어도 일정을 만드는 말과 글이 함께 있으면 모델이 나눠 한다", () => {
    expect(bundlesScheduleWork("내일 점검 일정을 만들고 안내문 초안도 써줘")).toBe(true);
    expect(matchDispatchIntent("[Muse 시험] 내일 점검 일정을 만들고 게시판에 공지 글을 써줘")).toBe(null);
    expect(matchDispatchIntent("내일까지 공지 초안 써 줘")).toBe("document-draft");
  });
});

describe("앞에서 만든 초안을 다시 알려 달라는 말(#850)", () => {
  it("새 문서 초안을 만들지 않는다", () => {
    expect(matchDispatchIntent("아까 만든 문서 초안 두 개의 제목과 본문을 각각 다시 알려줘")).toBe(null);
    expect(matchDispatchIntent("문서 초안 보여줘")).toBe(null);
    expect(matchDispatchIntent("문서 초안 만들어 줘")).toBe("document-draft");
  });
});

describe("불러 준 제목·본문 값으로 할 일을 고르지 않기(#858)", () => {
  test("제목·본문에 「점검」이 있어도 문서 초안이다", () => {
    const message = "[Muse 시험] 문서 초안 만들어줘. 제목은 [Muse 시험] 내일 점검 일정 안내, 본문은 내일 오후 2시 점검 예정입니다";
    expect(requestPart(message)).not.toContain("점검");
    expect(matchDispatchIntent(message)).toBe("document-draft");
    expect(matchDispatchIntent("제목: 시설 점검\n본문: 2시 점검\n문서 초안 만들어 줘")).toBe("document-draft");
    expect(matchDispatchIntent('본문은 "점검 결과"라고 해서 회의록 작성해줘')).toBe("document-draft");
  });

  test("붙여 넣은 자료의 낱말로 고르지 않는다", () => {
    const memo = "관찰 메모로 과학 세특 초안 써 줘.\n- 가온: 가설 세 번 고침\n- 나린: 친구 질문에 그림 그려서 설명, 결과표 단위 틀린 것 찾아냄";
    expect(matchDispatchIntent(memo)).not.toBe("generate_image");
    expect(matchDispatchIntent("- 봄 소풍\n- 벚꽃\n이걸로 포스터 이미지 만들어 줘")).toBe(null);
    expect(matchDispatchIntent("벚꽃 그림 그려 줘\n- 분홍색\n- 넓은 하늘")).toBe("generate_image");
  });

  test("요청 자체가 점검이면 그대로 문서 점검이다", () => {
    expect(matchDispatchIntent("표·안전 점검표·담당자 역할 칸(빈칸) 넣어 1장 문서로 정리해 줘.")).toBeNull(); // #2910
    expect(matchDispatchIntent("문서 검토해 줘")).toBe("document-review");
    expect(matchDispatchIntent("이번 공문 문서 점검해 줘")).toBe("document-review");
  });
});
