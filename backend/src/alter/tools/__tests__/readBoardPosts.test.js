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
    expect(out.summary).toContain("볼 수 있는 사람: 보드 구성원 전체. 누가 읽었는지는 기록이 없습니다.");
    expect(out.summary).toContain("광합성, 호흡, 소화. 12월 18일(금) 2교시");
    expect(out.summary).toContain("- 학생1(2026년 12월 11일 (금)): 범위에 유전도 들어가나요?");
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
    expect(list.summary).toContain("「기말고사 범위 안내」 · 2학년 과학 기말고사 대비 · 박선생 · 2026년 12월 10일 (목) · 댓글 2개");
    expect(list.summary).toContain("「실험 보고서 양식」 · 2학년 과학 기말고사 대비 · 박선생 · 2026년 12월 10일 (목) · 댓글 0개");
    const only = await readBoardPosts.handler(ctx(), { board: "과학", withComments: true });
    expect(only.summary).toMatch(/^「2학년 과학 기말고사 대비」 보드에서 댓글 달린 글 1개\(최근 글 3개 중\)/);
    expect(only.summary).not.toContain("실험 보고서 양식");
    const none = await readBoardPosts.handler(ctx(), { board: "2학년 1반", withComments: true });
    expect(none.summary).toBe("「2학년 1반」 보드의 최근 글 1개 중 댓글 달린 글이 없습니다.");
  });
});
