import { quoteCarries } from "../../../routing/rules/afterSave.js";
import { askedTitle, retitleFor } from "../postAsk.js";
import { keepLineBreaks, withLineBreaks } from "../postText.js";
import { boardBornAt, justMadeBoard, saysJustMade } from "../recentBoard.js";

describe("보드 글 본문 줄바꿈 (#1378)", () => {
  test("글 줄 사이 한 줄바꿈은 빈 줄로 나눠 저장 뒤에도 줄이 나뉜다", () => {
    expect(keepLineBreaks("24라운드 복합 문맥 시험입니다.\n보드·문서·댓글 흐름을 확인합니다.")).toBe(
      "24라운드 복합 문맥 시험입니다.\n\n보드·문서·댓글 흐름을 확인합니다."
    );
  });
  test("목록·표·코드 블록·이미 나뉜 줄은 그대로 둔다", () => {
    expect(keepLineBreaks("머리\n- 하나\n- 둘\n끝")).toBe("머리\n- 하나\n- 둘\n끝");
    expect(keepLineBreaks("```\na\nb\n```")).toBe("```\na\nb\n```");
    expect(keepLineBreaks("가\n\n나")).toBe("가\n\n나");
    expect(keepLineBreaks("가  \n나")).toBe("가  \n나");
    expect(keepLineBreaks("한 줄")).toBe("한 줄");
  });
  test("쓰기 입력의 content·append에만 건다", () => {
    expect(withLineBreaks({ title: "a\nb", content: "가\n나", append: "다\n라" })).toEqual({ title: "a\nb", content: "가\n\n나", append: "다\n\n라" });
    expect(withLineBreaks({ action: "publish" })).toEqual({ action: "publish" });
  });
});

describe("공개 바꾸기와 같이 말한 제목 바꾸기 (#1377)", () => {
  const post = { title: "[피클 시험] 24R 문서" };
  const ask = "그 글 제목을 '[피클 시험] 24R 문서-수정'으로 바꾸고, 공개로 전환해 줘";
  test("말에 제목·바꾸는 말과 새 따옴표 이름이 하나 있으면 그 제목", () => {
    expect(askedTitle(ask, post)).toBe("[피클 시험] 24R 문서-수정");
    expect(retitleFor({ action: "publish" }, post, ask, "24R 보드")).toBe("[피클 시험] 24R 문서-수정");
  });
  test("제목을 바꾸라는 말이 없거나 지금 제목·보드 이름뿐이면 바꾸지 않는다", () => {
    expect(askedTitle("'[피클 시험] 24R 문서' 글을 공개해 줘", post)).toBe("");
    expect(askedTitle("제목 바꿔 줘 '24R 보드'", post, "24R 보드")).toBe("");
    expect(retitleFor({ title: post.title }, post, "공개해 줘", "")).toBe("");
  });
  test("모델이 넣은 title이 먼저다", () => {
    expect(retitleFor({ title: "새 제목" }, post, ask, "")).toBe("새 제목");
  });
});

describe("방금 만든 보드 (#1376)", () => {
  const now = Date.parse("2026-12-16T01:00:00Z");
  const idAt = (ms) => `${Math.floor(ms / 1000).toString(16).padStart(8, "0")}0000000000000000`;
  const boards = [
    { _id: idAt(now - 3 * 24 * 3600 * 1000), title: "옛 보드" },
    { _id: idAt(now - 5 * 60 * 1000), title: "[피클 시험] 24R 보드" },
    { _id: idAt(now - 60 * 60 * 1000), title: "한 시간 전 보드" },
    { _id: "course:abc", title: "수업 자리" },
  ];
  test("말이 새로 만든 보드를 가리키면 하루 안에 생긴 가장 최근 보드", () => {
    expect(saysJustMade("방금 만든 보드에 비공개 글로 써 줘")).toBe(true);
    expect(justMadeBoard(boards, "방금 만든 보드에 비공개 글로 써 줘", now).title).toBe("[피클 시험] 24R 보드");
  });
  test("그런 말이 없거나 하루 안에 생긴 보드가 없으면 null", () => {
    expect(justMadeBoard(boards, "학부모 보드에 써 줘", now)).toBeNull();
    expect(justMadeBoard([boards[0]], "방금 만든 보드에", now)).toBeNull();
  });
  test("createdAt이 있으면 그것을, 수업 자리는 0", () => {
    expect(boardBornAt({ _id: "x", createdAt: "2026-12-16T00:00:00Z" })).toBe(Date.parse("2026-12-16T00:00:00Z"));
    expect(boardBornAt({ _id: "course:abc" })).toBe(0);
  });
});

describe("남은 단계의 목적과 사용자 말 (#1365)", () => {
  test("공개·지우기·옮기기 목적은 quote에도 그 말이 있어야 한다", () => {
    expect(quoteCarries({ purpose: "만든 글 공개하기", quote: "비공개 글로" })).toBe(false);
    expect(quoteCarries({ purpose: "만든 글 공개하기", quote: "다 쓰면 공개로 바꿔 줘" })).toBe(true);
    expect(quoteCarries({ purpose: "글 지우기", quote: "제목 보여 줘" })).toBe(false);
    expect(quoteCarries({ purpose: "제목 보여 주기", quote: "비공개 글로" })).toBe(true);
  });
});
