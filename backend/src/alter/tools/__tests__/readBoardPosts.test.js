import { Types } from "mongoose";
import readBoardPosts from "../defs/readBoardPosts.tool.js";

const me = new Types.ObjectId();
const other = new Types.ObjectId();
const user = { _id: me, academyId: "acad", userId: "t1", userName: "김선생", auth: "member" };
const science = { _id: "b".repeat(24), name: "2학년 과학 기말고사 대비", schoolId: "s1" };
const homeroom = { _id: "c".repeat(24), name: "2학년 1반", schoolId: "s1" };

const post = (extra) => ({
  isDraft: false,
  isPinned: false,
  author: other,
  authorId: "t2",
  authorName: "박선생",
  createdAt: new Date("2026-12-10T01:00:00Z"),
  ...extra,
});
const POSTS = [
  post({ _id: "1".repeat(24), board: science._id, title: "기말고사 범위 안내", content: "# 범위\n\n광합성, 호흡, 소화. 12월 18일(금) 2교시" }),
  post({ _id: "2".repeat(24), board: science._id, title: "실험 보고서 양식", content: "보고서는 A4 한 장" }),
  post({ _id: "3".repeat(24), board: science._id, title: "내 초안", content: "아직 안 올림", isDraft: true, author: me, authorId: "t1" }),
  post({ _id: "4".repeat(24), board: science._id, title: "남의 초안", content: "비밀", isDraft: true }),
  post({ _id: "5".repeat(24), board: homeroom._id, title: "현장학습 안내", content: "기말고사 끝나고 12월 23일 현장학습" }),
];

/** findPosts 흉내: 보드·id·제목/본문 정규식만 본다. */
const findPosts = async (filter) =>
  POSTS.filter((row) => {
    const boards = (filter.board?.$in || []).map(String);
    if (boards.length && !boards.includes(String(row.board))) return false;
    if (filter._id && String(row._id) !== String(filter._id)) return false;
    if (filter.$or) return filter.$or.some((cond) => Object.entries(cond).every(([key, re]) => re.test(row[key])));
    return true;
  });

const ctx = (extra = {}) => ({
  user,
  academyId: "acad",
  pageContext: {},
  ...extra,
  deps: {
    loadReadableBoards: async () => [
      { board: science, role: "teacher" },
      { board: homeroom, role: "teacher" },
    ],
    findPosts,
    countComments: async (ids) => new Map(ids.map(String).filter((id) => id === "1".repeat(24)).map((id) => [id, 2])),
    loadComments: async () => ({
      count: 1,
      rows: [{ authorName: "학생1", content: "범위에 유전도 들어가나요?", createdAt: new Date("2026-12-11T01:00:00Z") }],
    }),
    ...(extra.deps || {}),
  },
});

describe("보드 글 읽기", () => {
  test("지금 연 보드의 최근 글을 보이는 것만 보여 준다(남의 비공개 초안은 빠진다)", async () => {
    const out = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id } }), {});
    expect(out.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드의 최근 글 3개/);
    expect(out.summary).toContain("「기말고사 범위 안내」 · 2학년 과학 기말고사 대비 · 박선생 · 2026년 12월 10일 (목)");
    expect(out.summary).toContain("「내 초안」");
    expect(out.summary).toContain("비공개 초안");
    expect(out.summary).not.toContain("남의 초안");
    expect(out.summary).not.toContain("현장학습");
  });

  test("보드 하나를 볼 때 보드 전체 글 수·안 읽은 글 수를 배지와 같은 셈으로 적는다(#1699)", async () => {
    const seen = [];
    const countBoardPosts = async (entry) => (seen.push(entry.board), { total: 39, unread: 19 });
    const out = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id }, deps: { countBoardPosts } }), {});
    expect(out.summary).toContain("이 보드 글 전체 39개, 그중 내가 안 읽은 글 19개(문서 탭 배지와 같은 셈");
    expect(seen).toEqual([science]);
    // 여러 보드를 볼 때는 세지 않는다.
    const many = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id }, deps: { countBoardPosts } }), { query: "기말고사" });
    expect(many.summary).not.toContain("글 전체");
  });

  test("보드 하나를 볼 때 활동 수를 글과 따로 적는다(글이 없을 때도)", async () => {
    const deps = { countBoardActivities: async () => 11 };
    const out = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id }, deps }), {});
    expect(out.summary).toContain("글과 따로 11개");
    const empty = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id }, deps: { ...deps, findPosts: async () => [] } }), {});
    expect(String(empty.summary.text ?? empty.summary)).toContain("글과 따로 11개");
    const many = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id }, deps }), { query: "기말고사" });
    expect(many.summary).not.toContain("활동 탭");
  });

  test("목록 글마다 작성자 말고 읽은 사람 수와 내가 읽었는지를 적는다(#1759)", async () => {
    const countReaders = async (posts) =>
      new Map(posts.map((one) => [String(one._id), { others: String(one._id) === "1".repeat(24) ? 3 : 0, mine: String(one._id) !== "2".repeat(24) }]));
    const asked = { pageContext: { boardId: science._id }, userMessage: "이 보드에서 아무도 아직 읽지 않은 글만 제목을 알려 줘", deps: { countReaders } };
    const out = await readBoardPosts.handler(ctx(asked), {});
    expect(out.summary).toContain("「기말고사 범위 안내」");
    expect(out.summary).toContain("작성자 말고 읽은 사람 3명 · 나는 읽음");
    expect(out.summary).toMatch(/「실험 보고서 양식」[^\n]*작성자 말고 읽은 사람 0명 · 나는 안 읽음/);
    expect(out.summary).toMatch(/「내 초안」[^\n]*작성자 말고 읽은 사람 0명\(작성자만 볼 수 있음\)/);
    expect(out.summary).toContain("「아무도 안 읽은 글」은 「작성자 말고 읽은 사람 0명」인 글");
    // 셈을 주지 않으면(시험 deps에 없음) 읽음 줄을 붙이지 않는다.
    const plain = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id } }), {});
    expect(plain.summary).not.toContain("읽은 사람");
    // 글 하나를 읽을 때도 읽은 사람 수를 준다(이름은 주지 않는다).
    const one = await readBoardPosts.handler(ctx({ deps: { countReaders } }), { post: "범위" });
    expect(one.summary).toContain("볼 수 있는 사람: 보드 구성원 전체. 작성자 말고 읽은 사람 3명 · 나는 읽음(누가 읽었는지 이름은 알려 주지 않음).");
  });

  test("찾을 말은 볼 수 있는 모든 보드의 제목·본문에서 찾는다", async () => {
    const out = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id } }), { query: "기말고사" });
    expect(out.summary).toMatch(/^볼 수 있는 보드 2곳에서 「기말고사」가 들어간 글 2개/);
    expect(out.summary).toContain("「현장학습 안내」 · 2학년 1반");
    expect(out.summary).toContain("기말고사 끝나고 12월 23일 현장학습");
  });

  test("글 하나는 본문과 댓글까지 읽고 바로가기를 준다", async () => {
    const out = await readBoardPosts.handler(ctx(), { post: "범위" });
    expect(out.summary).toContain("「2학년 과학 기말고사 대비」 보드의 글 「기말고사 범위 안내」");
    expect(out.summary).toContain("박선생 · 2026년 12월 10일 (목) · 본문 33자 · 댓글 1개 · 조회 0회");
    expect(out.summary).toContain("볼 수 있는 사람: 보드 구성원 전체.");
    expect(out.summary).toContain("광합성, 호흡, 소화. 12월 18일(금) 2교시");
    expect(out.summary).toContain("- 학생1(2026년 12월 11일 (금) 10:00): 범위에 유전도 들어가나요?");
    expect(out.links[0].path).toBe(`/boards/${science._id}/post/${"1".repeat(24)}`);
  });

  test("글 화면에서 찾을 말 없이 부르면 지금 연 글을 읽는다", async () => {
    const out = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id, postId: "2".repeat(24) } }), {});
    expect(out.summary).toContain("「실험 보고서 양식」");
    expect(out.summary).toContain("보고서는 A4 한 장");
  });

  test("남의 비공개 초안은 id로도 읽지 못하고, 제목이 겹치면 고르게 한다", async () => {
    const hidden = await readBoardPosts.handler(ctx(), { post: "4".repeat(24) });
    expect(hidden.summary).toBe("그 글을 찾지 못했거나 볼 권한이 없습니다.");
    const many = await readBoardPosts.handler(ctx(), { post: "안내" });
    expect(many.summary).toMatch(/제목이 비슷한 글이 2개입니다/);
  });

  test("보드 이름이 맞지 않으면 볼 수 있는 보드를 알려 준다", async () => {
    const out = await readBoardPosts.handler(ctx(), { board: "수학" });
    expect(out.summary).toContain("「수학」이 들어간 보드가 없습니다. 볼 수 있는 보드: 「2학년 과학 기말고사 대비」, 「2학년 1반」.");
  });
});

describe("볼 수 있는 사람", () => {
  const { audienceLine } = require("../lib/boardPosts.js");
  test("읽기 대상이 정해진 글은 그 사람들만, 초안은 작성자만", () => {
    expect(audienceLine({ permissionRead: { users: [{ userName: "김하늘" }, { userId: "lee01" }] } })).toBe("볼 수 있는 사람: 2명만(김하늘, lee01)");
    expect(audienceLine({ isDraft: true })).toBe("볼 수 있는 사람: 작성자만(비공개 초안)");
    expect(audienceLine({ permissionRead: { users: [] } })).toBe("볼 수 있는 사람: 보드 구성원 전체");
  });
});

describe("보드 글 목록의 댓글 수", () => {
  test("목록 줄마다 댓글 수를 적고, 댓글 달린 글만 고를 수 있다", async () => {
    const list = await readBoardPosts.handler(ctx({ pageContext: { boardId: science._id } }), {});
    expect(list.summary).toContain("「기말고사 범위 안내」 · 2학년 과학 기말고사 대비 · 박선생 · 2026년 12월 10일 (목) 10:00 · 댓글 2개");
    expect(list.summary).toContain("「실험 보고서 양식」 · 2학년 과학 기말고사 대비 · 박선생 · 2026년 12월 10일 (목) 10:00 · 댓글 0개");
    const only = await readBoardPosts.handler(ctx(), { board: "과학", withComments: true });
    expect(only.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드에서 댓글 달린 글 1개\(최근 글 3개 중\)/);
    expect(only.summary).not.toContain("실험 보고서 양식");
    const none = await readBoardPosts.handler(ctx(), { board: "2학년 1반", withComments: true });
    expect(none.summary).toBe("「2학년 1반」 보드의 최근 글 1개 중 댓글 달린 글이 없습니다.");
  });

  describe("#772 비슷한 제목의 글 고르기", () => {
    const twins = [
      post({ _id: "a".repeat(24), board: science._id, title: "2학년 과학 기말고사 범위 안내", content: "범위", viewCount: 14 }),
      post({ _id: "d".repeat(24), board: science._id, title: "2학년 과학 기말고사 범위 안내", content: "범위(수정)", viewCount: 2 }),
      post({ _id: "e".repeat(24), board: science._id, title: "기말고사 범위 안내 (지난 학기)", content: "지난 범위" }),
    ];
    const twinCtx = (extra = {}) =>
      ctx({
        ...extra,
        deps: {
          findPosts: async () => twins,
          countComments: async (ids) => new Map(ids.map(String).map((id) => [id, id === "d".repeat(24) ? 5 : 0])),
          loadComments: async (one) => ({
            count: 2,
            rows: [
              { authorName: "학생1", content: "3단원 유전 단원에서 계산 문제도 나오나요?", createdAt: new Date("2026-12-12T09:00:00Z") },
              { authorName: "학생2", content: "계산기는요?", createdAt: new Date("2026-12-12T09:05:00Z"), parentComment: "x" },
            ],
            post: one,
          }),
          ...(extra.deps || {}),
        },
      });

    test("후보가 여럿이면 댓글 수와 id를 적어 되묻게 한다", async () => {
      const out = await readBoardPosts.handler(twinCtx(), { post: "기말고사 범위 안내" });
      expect(out.summary).toMatch(/^제목이 비슷한 글이 3개입니다\. 사용자에게 물어 고른 글의 id를 post에/);
      expect(out.summary).toContain(`댓글 5개 · 조회 2회: 범위(수정) (id ${"d".repeat(24)})`);
      expect(out.summary).toContain(`(id ${"a".repeat(24)})`);
    });

    test("댓글 달린 글을 찾는 중이면 댓글 있는 글로 좁혀 바로 읽고, 댓글은 시각·답글 표시와 함께 준다", async () => {
      const out = await readBoardPosts.handler(twinCtx(), { post: "기말고사 범위 안내", withComments: true });
      expect(out.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드의 글 「2학년 과학 기말고사 범위 안내」/);
      expect(out.summary).toContain("- 학생1(2026년 12월 12일 (토) 18:00): 3단원 유전 단원에서 계산 문제도 나오나요?");
      expect(out.summary).toContain("- ↳ 학생2(2026년 12월 12일 (토) 18:05): 계산기는요?");
    });

    test("되묻기 답을 제목으로 넘겨도(맞는 제목 없음) 댓글 있는 글이 하나면 그 글을 읽는다", async () => {
      const out = await readBoardPosts.handler(twinCtx(), { post: "댓글이 달린 글", withComments: true });
      expect(out.summary).toMatch(/보드의 글 「2학년 과학 기말고사 범위 안내」/);
      const miss = await readBoardPosts.handler(twinCtx(), { post: "댓글이 달린 글" });
      expect(miss.summary).toMatch(/제목에 들어간 글을 찾지 못했습니다\. 고를 글의 id를 post에/);
      expect(miss.summary).toContain(`(id ${"e".repeat(24)})`);
    });

    test("지금 연 글이 후보 안에 있으면 그 글을 읽는다", async () => {
      const out = await readBoardPosts.handler(twinCtx({ pageContext: { boardId: science._id, postId: "a".repeat(24) } }), {
        post: "기말고사 범위 안내",
      });
      expect(out.summary).toMatch(/보드의 글 「2학년 과학 기말고사 범위 안내」/);
      expect(out.links[0].path).toBe(`/boards/${science._id}/post/${"a".repeat(24)}`);
    });
  });
});

describe("최신순 글 목록과 반응 수(#888)", () => {
  test("목록은 고정 글도 올린 시각 최신순에 섞고, 같은 날 글을 시각으로 가른다", async () => {
    const asked = [];
    const rows = [
      post({ _id: "6".repeat(24), board: science._id, title: "[Muse 시험] 점검 안내", createdAt: new Date("2026-12-11T03:00:00Z"), isPinned: true }),
      post({ _id: "7".repeat(24), board: science._id, title: "[Muse 시험] 여러단계 재확인 0720", createdAt: new Date("2026-12-12T22:20:00Z") }),
    ];
    const out = await readBoardPosts.handler(
      ctx({ deps: { ...ctx().deps, findPosts: async (filter, limit, options) => (asked.push(options), options?.newest ? [rows[1], rows[0]] : rows) } }),
      { board: "과학", query: "[Muse 시험]" }
    );
    expect(asked[0]).toEqual({ newest: true });
    expect(out.summary).toContain("올린 시각 최신순(고정 글도 날짜순에 섞음");
    const lines = out.summary.split("\n").filter((line) => line.startsWith("- "));
    expect(lines[0]).toContain("「[Muse 시험] 여러단계 재확인 0720」 · 2학년 과학 기말고사 대비 · 박선생 · 2026년 12월 13일 (일) 07:20");
    expect(lines[1]).toContain("2026년 12월 11일 (금) 12:00 · 고정");
  });

  test("반응 수를 물으면 보드 글에는 반응 기능이 없다고 알린다", async () => {
    const asked = await readBoardPosts.handler(ctx({ userMessage: "최신 글 5개의 댓글 수, 반응 수를 표로", pageContext: { boardId: science._id } }), {});
    expect(asked.summary).toContain("보드 글에는 반응(좋아요·공감) 기능이 없습니다");
    const plain = await readBoardPosts.handler(ctx({ userMessage: "최신 글 보여줘", pageContext: { boardId: science._id } }), {});
    expect(plain.summary).not.toContain("반응");
  });
  test("「이 보드」라고 하면 모델이 다른 보드 이름을 넘겨도 지금 연 보드를 본다", async () => {
    const out = await readBoardPosts.handler(
      ctx({ userMessage: "이 보드에 오늘 올라온 글을 최신순으로 정리해줘", pageContext: { boardId: homeroom._id } }),
      { board: "과학" }
    );
    expect(out.summary).toMatch(/^「2학년 1반」 보드의 최근 글 1개/);
    expect(out.summary).toContain("「현장학습 안내」");
    expect(out.summary).not.toContain("기말고사 범위 안내");
  });

  test("「이 보드」라고 하며 찾을 말을 줘도 지금 연 보드에서만 찾는다", async () => {
    const out = await readBoardPosts.handler(
      ctx({ userMessage: "이 게시판에서 기말고사 들어간 글 찾아줘", pageContext: { boardId: homeroom._id } }),
      { query: "기말고사" }
    );
    expect(out.summary).toMatch(/^「2학년 1반」 보드에서 「기말고사」가 들어간 글 1개/);
  });

  test("보드를 가리키지 않는 말(학급이 게시판에…)이나 연 보드가 없으면 넘긴 보드 이름을 따른다", async () => {
    const named = await readBoardPosts.handler(
      ctx({ userMessage: "우리 학급이 게시판에 올린 글 중 과학 보드 것", pageContext: { boardId: homeroom._id } }),
      { board: "과학" }
    );
    expect(named.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드의 최근 글/);
    const noPage = await readBoardPosts.handler(ctx({ userMessage: "이 보드 글 보여줘" }), { board: "과학" });
    expect(noPage.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드의 최근 글/);
  });
});

describe("따옴표로 짚은 글은 턴 앞에 본문을 미리 읽는다(#1867 재검증)", () => {
  test("제목이 띄어쓰기 빼고 똑같은 글만, 볼 수 있는 것만 싣는다", async () => {
    const note = await readBoardPosts.preread(
      ctx(),
      "다음 두 글의 실제 내용만 근거로 조언해 줘. 1) '기말고사 범위  안내' 2) '내 초안' 3) '남의 초안'"
    );
    expect(note).toMatch(/「2학년 과학 기말고사 대비」 보드의 글 「기말고사 범위 안내」\(id 1{24}\): 범위 광합성, 호흡, 소화/);
    expect(note).toMatch(/비공개 초안 「내 초안」/);
    expect(note).not.toMatch(/남의 초안|비밀/);
  });

  test("따옴표 이름이 없거나 맞는 글이 없으면 싣지 않는다", async () => {
    expect(await readBoardPosts.preread(ctx(), "최근 글 보여 줘")).toBe("");
    expect(await readBoardPosts.preread(ctx(), "'없는 글' 읽어 줘")).toBe("");
  });
});

describe("기간·작성자·첨부로 거른 글(#2645)", () => {
  const many = [
    ...Array.from({ length: 14 }, (_, i) => post({ _id: `a${String(i).padStart(23, "0")}`, board: science._id, title: `새 글 ${i}`, content: "", createdAt: new Date(Date.UTC(2026, 11, 22, 1, i)) })),
    post({ _id: "e".repeat(24), board: science._id, title: "피클 보고", content: "", authorName: "관리자피클", createdAt: new Date("2026-12-12T01:00:00Z"), attachments: [{ key: "k" }] }),
  ];
  const find = async (filter, limit) =>
    many
      .filter((row) => (filter.board?.$in || []).map(String).includes(String(row.board)))
      .filter((row) => !filter.createdAt || row.createdAt >= filter.createdAt.$gte)
      .filter((row) => !filter.authorName || filter.authorName.test(row.authorName))
      .filter((row) => !filter["attachments.key"] || (row.attachments || []).some((one) => typeof one.key === "string"))
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);
  const c = () => ctx({ now: "2026-12-23T07:00:00Z", pageContext: { boardId: science._id }, deps: { findPosts: find } });

  test("최근 N일 글은 10개로 자르지 않고 모두 센다", async () => {
    const out = await readBoardPosts.handler(c(), { days: 7 });
    expect(out.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드에서 최근 7일 안에 올린 글 모두 14개/);
    expect(out.summary).not.toContain("피클 보고");
  });

  test("작성자로 거르고, 없으면 글쓴이별 글 수를 준다", async () => {
    const out = await readBoardPosts.handler(c(), { author: "관리자피클" });
    expect(out.summary).toMatch(/「관리자피클」이 쓴 글 모두 1개/);
    const none = await readBoardPosts.handler(c(), { author: "관리자듀엣" });
    expect(none.summary).toContain("글쓴이별 글 수: 박선생 14개, 관리자피클 1개.");
  });

  test("첨부 파일이 붙은 글만", async () => {
    const out = await readBoardPosts.handler(c(), { withFiles: true });
    expect(out.summary).toMatch(/첨부 파일이 붙은 글 모두 1개/);
  });
});
