/**
 * 사용자가 말한 보드가 없으면 아무 보드나 고르지 않고 코드가 고르는 카드를 낸다(2026-12-16 기준선 「나의 보드」).
 */
import writePost from "../defs/writePost.tool.js";
import readBoardPosts from "../defs/readBoardPosts.tool.js";
import { pickBoard } from "../lib/boardTargets.js";
import { missingBoardAsk, missingSaidBoard, saidBoardPhrase } from "../lib/saidBoard.js";

const DEV = { _id: "6b1dcd3a1d00a5b4e41ed198", name: "Altsis 개발팀" };
const SCI = { _id: "c".repeat(24), name: "2학년 과학" };
const user = { _id: "u1", userId: "t1", userName: "김선생", auth: "member" };

describe("말한 보드 이름 읽기", () => {
  test.each([
    ["나의 보드에 글 써 줘", "나의 보드"],
    ["나의보드에 글 써 줘", "나의 보드"],
    ["내 보드에서 최근 글 보여 줘", "내 보드"],
    ["과학반 게시판에 올려 줘", "과학반 게시판"],
  ])("%s → %s", (message, phrase) => {
    expect(saidBoardPhrase(message)?.phrase).toBe(phrase);
  });

  test.each([
    "이 보드에 글 써 줘",
    "방금 만든 보드에 글 써 줘",
    "수업 보드에 올려 줘",
    "공지 글을 보드에 올려 줘",
    "새 보드 만들어 줘",
    "글을 쓸 수 있는 보드 알려 줘",
    "키보드 단축키 알려 줘",
    "보드에 글 써 줘",
    // #1915: 앞 문장 끝 낱말을 보드 이름으로 붙이지 않는다.
    "「52R 글B」 글과 「52R 활동」 활동을 지워 줘. 보드는 아직 지우지 마.",
    "글을 지우고, 보드는 그대로 둬",
  ])("이름이 아님: %s", (message) => {
    expect(saidBoardPhrase(message)).toBeNull();
  });

  test("있는 보드는 짚어도 없는 보드가 아니다", () => {
    expect(missingSaidBoard([DEV, SCI], "나의 보드에 글 써 줘")).toBe("나의 보드");
    expect(missingSaidBoard([DEV, SCI], "Altsis 개발팀 보드에 글 써 줘")).toBeNull();
    expect(missingSaidBoard([DEV, SCI], "개발팀 보드에 글 써 줘")).toBeNull();
    expect(missingSaidBoard([{ _id: "d".repeat(24), name: "나의 보드" }], "나의 보드에 글 써 줘")).toBeNull();
    expect(missingSaidBoard([DEV], "글 하나 써 줘")).toBeNull();
  });
});

describe("pickBoard", () => {
  test("보드가 하나뿐이어도 말한 보드가 없으면 고르지 않는다", () => {
    const picked = pickBoard([DEV], "", "", { message: "나의 보드에 '[측정] 기준선 공지' 글을 비공개로 써 줘" });
    expect(picked.board).toBeUndefined();
    expect(picked.said).toBe("나의 보드");
    expect(picked.candidates).toEqual([DEV]);
  });

  test("모델이 다른 보드 이름을 넣어도 사용자 말이 이긴다", () => {
    const picked = pickBoard([DEV, SCI], "Altsis 개발팀", "", { message: "나의 보드에 글 써 줘" });
    expect(picked.said).toBe("나의 보드");
  });

  test("보기를 고른 뒤(말이 보드 이름)에는 그대로 고른다", () => {
    expect(pickBoard([DEV, SCI], "Altsis 개발팀", "", { message: "Altsis 개발팀" }).board).toBe(DEV);
    // 카드를 누를 때(commit)는 말 없이 id로 고른다.
    expect(pickBoard([DEV, SCI], DEV._id).board).toBe(DEV);
  });

  test("사용자가 보드를 말하지 않았고 모델이 지어낸 이름이 없으면, 하나뿐인 보드를 고른다(기준선 3회차)", () => {
    const message = "학부모 만족도 설문 활동 만들어 줘. 5점 척도 문항 6개와 자유 의견 1개";
    expect(pickBoard([DEV], "학부모 보드", "", { message }).board).toBe(DEV);
    // 여럿이면 여전히 고르게 한다.
    expect(pickBoard([DEV, SCI], "학부모 보드", "", { message }).board).toBeUndefined();
  });

  // #1194 47R: 보드를 말하지 않은 「새 양식 만들어 줘」에 모델이 공용 「Altsis 개발팀」을 넣어 카드를 만들었다.
  test("쓰기 도구에서 모델이 고른 보드가 말·앞 대화에 없으면 후보로 묻는다", () => {
    const PICKLE = { _id: "d".repeat(24), name: "[피클 시험] 48R 보드" };
    const boards = [DEV, SCI, PICKLE];
    const message = "새 양식 '설문'을 만들어 줘. 질문은 3개야";
    const loose = pickBoard(boards, "Altsis 개발팀", "", { message, heard: "" });
    expect(loose.board).toBeUndefined();
    expect(loose.candidates).toHaveLength(3);
    // 앞 대화에 그 보드가 나왔거나, 연 보드이거나, heard를 넘기지 않은 읽기 도구면 그대로 둔다.
    expect(pickBoard(boards, "[피클 시험] 48R 보드", "", { message, heard: "「[피클 시험] 48R 보드」에 글을 올렸습니다." }).board).toBe(PICKLE);
    expect(pickBoard(boards, "Altsis 개발팀", DEV._id, { message, heard: "" }).board).toBe(DEV);
    expect(pickBoard(boards, "Altsis 개발팀", "", { message }).board).toBe(DEV);
    // 사용자 말의 낱말에 맞는 보드가 하나뿐이면 둔다.
    expect(pickBoard(boards, "2학년 과학", "", { message: "과학 보드에 설문 만들어 줘", heard: "" }).board).toBe(SCI);
  });
});

describe("고르는 카드", () => {
  test("보기는 고를 수 있는 보드와 새 보드 만들기, 질문은 말한 이름", () => {
    const { ask, summary } = missingBoardAsk({ mode: "chat" }, { phrase: "나의 보드", candidates: [DEV], what: "쓸" });
    expect(ask.question).toBe("「나의 보드」를 찾지 못했어요. 어느 보드에 쓸까요?");
    expect(ask.options.map((one) => one.label)).toEqual(["Altsis 개발팀", "새 보드 만들기"]);
    expect(ask.options[0].ref).toBe(DEV._id);
    expect(summary).toContain("보드를 만들지 말고");
  });

  test("읽기는 새 보드 보기가 없고, 대화 밖이나 「알아서」면 카드 없이 사실만", () => {
    expect(missingBoardAsk({}, { phrase: "나의 보드", candidates: [DEV], allowNew: false }).ask.options).toHaveLength(1);
    expect(missingBoardAsk({ mode: "event" }, { phrase: "나의 보드", candidates: [DEV] }).ask).toBeNull();
    expect(missingBoardAsk({ decideForMe: true }, { phrase: "나의 보드", candidates: [DEV] }).ask).toBeNull();
  });

  test("write_post: 카드 대신 고르는 카드를 돌려준다", async () => {
    const ctx = {
      user,
      academyId: "acad",
      school: { _id: "s1" },
      seasonId: "season1",
      pageContext: {},
      userMessage: "나의 보드에 '[측정] 기준선 공지' 글을 비공개로 써 줘. 본문은 '측정용 글입니다.'",
      deps: { loadWritableBoards: async () => [DEV], loadMyPosts: async () => [] },
    };
    const out = await writePost.propose(ctx, { action: "create", board: "Altsis 개발팀", title: "[측정] 기준선 공지", content: "측정용 글입니다." });
    expect(out.summary).toContain("보드를 만들지 말고");
    expect(out.ask.question).toContain("「나의 보드」");
    expect(out.ask.options.map((one) => one.label)).toEqual(["Altsis 개발팀", "새 보드 만들기"]);
  });

  test("read_board_posts: 없는 보드의 글을 다른 보드에서 읽지 않는다", async () => {
    const ctx = {
      user,
      academyId: "acad",
      pageContext: {},
      userMessage: "나의 보드에서 가장 최근 글에 댓글 2개 달아 줘",
      deps: { loadReadableBoards: async () => [{ board: DEV, role: "teacher" }], findPosts: async () => [] },
    };
    const out = await readBoardPosts.handler(ctx, {});
    expect(out.ask.options.map((one) => one.label)).toEqual(["Altsis 개발팀"]);
    expect(out.summary).toContain("「나의 보드」");
  });

  test("read_board_posts: 보드를 연 채 보드 이름 없이 읽으면 묻지 않는다(#2628)", async () => {
    const ctx = {
      user,
      academyId: "acad",
      pageContext: { boardId: DEV._id },
      userMessage: "제목에 꺾쇠(< >)가 들어간 보드 문서를 찾아 줘. 아무것도 바꾸지 마.",
      deps: { loadReadableBoards: async () => [{ board: DEV, role: "teacher" }], findPosts: async () => [], countBoardPosts: async () => null },
    };
    const out = await readBoardPosts.handler(ctx, { query: "<" });
    expect(out.ask).toBeUndefined();
  });
});
