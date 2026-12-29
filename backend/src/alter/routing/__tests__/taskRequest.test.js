import { taskRequest } from "../rules/taskRequest.js";

describe("되묻기 답의 처음 요청(#787)", () => {
  test("앞 Alter 말이 되묻기였으면 그 앞 사용자 요청을 함께 본다", () => {
    const history = [
      { role: "user", content: "안내 글 쓰고 저장한 글 보여줘" },
      { role: "assistant", content: "어느 보드에 올릴까요?\n[보인 보기] [Muse 시험] 게시판 / 2학년 과학" },
    ];
    expect(taskRequest("[Muse 시험] 게시판", history)).toBe("안내 글 쓰고 저장한 글 보여줘\n[Muse 시험] 게시판");
  });

  test("되묻기가 아니면 이번 말만", () => {
    const history = [
      { role: "user", content: "안내 글 써 줘" },
      { role: "assistant", content: "카드를 눌러 주세요." },
    ];
    expect(taskRequest("고마워", history)).toBe("고마워");
    expect(taskRequest("고마워", [])).toBe("고마워");
  });

  test("되묻기가 이어지면 처음 요청까지 거슬러 간다", () => {
    const history = [
      { role: "user", content: "공지 올리고 공개해 줘" },
      { role: "assistant", content: "어느 보드?\n[보인 보기] A / B" },
      { role: "user", content: "A" },
      { role: "assistant", content: "어느 글?\n[보인 보기] 가 / 나" },
    ];
    expect(taskRequest("가", history)).toBe("공지 올리고 공개해 줘\nA\n가");
  });
});
