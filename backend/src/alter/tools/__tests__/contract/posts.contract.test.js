/**
 * 계약 시험: 보드 글 읽기 도구가 보드 화면과 같은 글을 본다(계획 5묶음, 메모리 DB).
 * - read_board_posts(보드를 연 화면, 찾을 말 없이) ↔ 보드 문서 탭(GET /posts?board=, controllers/posts.js find):
 *   화면이 막는 보드(403)의 글은 도구도 내놓지 않고, 화면이 보여 주는 글 제목과 도구가 보여 주는 글 제목이 같아야 한다.
 *   보드마다 글이 열 개 이하라 화면(기본 20개)과 도구(10개) 모두 잘리지 않는다. 화면은 limit 100으로 부른다.
 *   목록 순서(화면은 고정 글 먼저, 도구는 날짜순)는 일부러 다르게 두었으므로 비교하지 않는다.
 * 지운 글과 남의 비공개 초안은 어느 쪽에도 나오면 안 된다.
 * 지운 보드에 남은 글은 화면(목록·글·댓글)이 누구에게나 404이고 도구도 내놓지 않는다(services/livePostBoard.js).
 * 지난 학기 보드는 그 학기 등록이 없는 사람에게 화면(목록·글·댓글)이 403이고 도구도 내놓지 않는다(services/boardAccess.js).
 * 댓글(목록·수)은 글을 볼 수 있는 사람에게만 열린다: 댓글 화면의 답은 글 화면의 답과 같다.
 * 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
 */
import { router as postRoutes } from "../../../../routes/posts.js";
import { router as commentRoutes } from "../../../../routes/comments.js";
import { Comment, Post } from "../../../../models/index.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, toolCtx } from "./fixtureSchool.js";
import { BOARD_IDS } from "./fixtureBoards.js";
import { DELETED_POST, POSTS, seedContractPosts } from "./fixturePosts.js";
import { gapsFor } from "./knownGaps.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다(courses.contract.test.js와 같음).
jest.mock("p-queue", () => ({
  __esModule: true,
  default: class PQueue {
    on() {
      return this;
    }
    add(task) {
      return Promise.resolve().then(task);
    }
  },
}));

const postsTool = contractTool("read_board_posts");

const PERSONAS = ["teacher", "otherTeacher", "academyAdmin", "schoolManager", "student"];
const BOARDS = ["lit", "sci", "team", "past"];
const TITLE_LINE = /^- 「(.+?)」 · /;

const sorted = (values) => [...(values || [])].sort();
/** 기대값: 화면에 있는 것에서 화면만의 차이를 빼고 도구만의 차이를 더한다. */
const expected = (screenKeys, person, part) => {
  const onlyScreen = new Set(gapsFor("read_board_posts", person, "screen", part));
  return sorted(new Set([...screenKeys.filter((key) => !onlyScreen.has(key)), ...gapsFor("read_board_posts", person, "tool", part)]));
};

const screenTitles = async (person, boardKey) => {
  const res = await callScreen(postRoutes, {
    path: "/",
    user: PEOPLE[person],
    academyId: EVAL_ACADEMY,
    query: { board: String(BOARD_IDS[boardKey]), limit: "100" },
  });
  if (res.status === 403) return { status: 403, titles: [] };
  if (res.status !== 200) throw new Error(`화면 ${res.status}: ${JSON.stringify(res.body)}`);
  return { status: 200, titles: sorted(res.body.posts.map((post) => post.title)) };
};

/** 그 보드를 연 화면에서 이름·찾을 말 없이 부른 도구가 보여 준 글 가운데 이 보드의 글 제목. */
const toolTitles = async (person, boardKey) => {
  const out = await postsTool.execute(toolCtx(person, { pageContext: { boardId: String(BOARD_IDS[boardKey]) } }), {});
  const shown = String(out.summary || "")
    .split("\n")
    .map((line) => line.match(TITLE_LINE)?.[1])
    .filter(Boolean);
  return { summary: out.summary, titles: sorted(shown.filter((title) => POSTS[boardKey].includes(title))) };
};

beforeAll(async () => {
  await startEvalMongo();
  await seedContractPosts();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe("고정 시험 자료", () => {
  it("학교 관리자는 문학탐구 보드에서 지운 글과 남의 비공개 초안 말고 다 본다", async () => {
    expect(await screenTitles("academyAdmin", "lit")).toEqual({
      status: 200,
      titles: sorted(["기말 범위 공지", "모둠 편성 안내", "교사용 채점 기준", "학기 시작 인사", "이교사 질문"]),
    });
  });
});

describe("read_board_posts ↔ 보드 문서 탭", () => {
  for (const person of PERSONAS) {
    for (const boardKey of BOARDS) {
      it(`${person} · ${boardKey} 보드: 보이는 글이 화면과 같다`, async () => {
        const screen = await screenTitles(person, boardKey);
        const tool = await toolTitles(person, boardKey);
        expect(tool.titles).toEqual(expected(screen.titles, person, boardKey));
        expect(tool.titles).not.toContain(DELETED_POST);
      });
    }
  }

  it("비공개 초안은 작성자에게만 보인다", async () => {
    expect((await toolTitles("teacher", "lit")).titles).toContain("수행평가 메모");
    for (const person of PERSONAS.filter((one) => one !== "teacher")) {
      expect((await toolTitles(person, "lit")).titles).not.toContain("수행평가 메모");
    }
  });

  it("knownGaps에 적은 차이는 지금도 실제로 있다(고쳐지면 목록에서 지운다)", async () => {
    for (const person of PERSONAS) {
      for (const boardKey of BOARDS) {
        const screen = await screenTitles(person, boardKey);
        const tool = await toolTitles(person, boardKey);
        for (const item of gapsFor("read_board_posts", person, "tool", boardKey)) {
          expect([person, boardKey, item, tool.titles.includes(item)]).toEqual([person, boardKey, item, true]);
          expect([person, boardKey, item, screen.titles.includes(item)]).toEqual([person, boardKey, item, false]);
        }
        for (const item of gapsFor("read_board_posts", person, "screen", boardKey)) {
          expect([person, boardKey, item, screen.titles.includes(item)]).toEqual([person, boardKey, item, true]);
          expect([person, boardKey, item, tool.titles.includes(item)]).toEqual([person, boardKey, item, false]);
        }
      }
    }
  });
});

describe("지운 보드에 남은 글", () => {
  it("화면은 글 목록·글·댓글 모두 누구에게나 404이고, 도구도 그 글을 내놓지 않는다", async () => {
    const gone = await Post(EVAL_ACADEMY).findOne({ title: POSTS.gone[0] }).lean();
    expect(gone).toBeTruthy();
    for (const person of PERSONAS) {
      const user = PEOPLE[person];
      const call = (router, path, query = {}) => callScreen(router, { path, user, academyId: EVAL_ACADEMY, query });
      const list = await call(postRoutes, "/", { board: String(BOARD_IDS.gone), limit: "100" });
      const one = await call(postRoutes, `/${gone._id}`);
      const comments = await call(commentRoutes, "/", { post: String(gone._id) });
      expect([person, list.status, one.status, comments.status]).toEqual([person, 404, 404, 404]);
      expect([person, (await toolTitles(person, "gone")).titles]).toEqual([person, []]);
    }
  });
});

const callAs = (person) => (router, path, query = {}) => callScreen(router, { path, user: PEOPLE[person], academyId: EVAL_ACADEMY, query });

describe("지난 학기 보드의 글", () => {
  it("그 학기 등록이 없는 교사·학생에게 화면(목록·글·댓글)은 403이고 도구도 내놓지 않는다. 만든 학교 관리자는 본다", async () => {
    const past = await Post(EVAL_ACADEMY).findOne({ title: POSTS.past[0] }).lean();
    expect(past).toBeTruthy();
    for (const person of ["teacher", "otherTeacher", "student"]) {
      const call = callAs(person);
      const list = await call(postRoutes, "/", { board: String(BOARD_IDS.past), limit: "100" });
      const one = await call(postRoutes, `/${past._id}`);
      const comments = await call(commentRoutes, "/", { post: String(past._id) });
      expect([person, list.status, one.status, comments.status]).toEqual([person, 403, 403, 403]);
      expect([person, (await toolTitles(person, "past")).titles]).toEqual([person, []]);
    }
    expect((await screenTitles("schoolManager", "past")).titles).toEqual(POSTS.past);
  });
});

describe("댓글은 글을 볼 수 있을 때만", () => {
  it("글마다 댓글 목록의 답(200·403)은 글 보기의 답과 같다", async () => {
    const posts = await Post(EVAL_ACADEMY).find({ board: { $in: [BOARD_IDS.lit, BOARD_IDS.team] }, isActive: true }).lean();
    expect(posts.length).toBeGreaterThan(3);
    for (const person of PERSONAS) {
      const call = callAs(person);
      for (const post of posts) {
        const one = await call(postRoutes, `/${post._id}`);
        const comments = await call(commentRoutes, "/", { post: String(post._id) });
        expect([person, post.title, comments.status]).toEqual([person, post.title, one.status]);
      }
    }
  });

  it("고른 사람만 보는 글의 댓글은 같은 보드의 다른 구성원이 읽거나 셀 수 없다", async () => {
    const picked = await Post(EVAL_ACADEMY).findOne({ title: "모둠 편성 안내" }).lean();
    await Comment(EVAL_ACADEMY).create({
      post: picked._id,
      author: PEOPLE.student._id,
      authorId: PEOPLE.student.userId,
      authorName: PEOPLE.student.userName,
      content: "확인했습니다",
    });
    const counts = async (person) =>
      (await callAs(person)(commentRoutes, "/counts", { posts: String(picked._id) })).body.counts[String(picked._id)];
    // 이교사는 문학탐구 보드의 writer(구성원)지만 이 글은 박학생에게만 열려 있다.
    expect((await callAs("otherTeacher")(commentRoutes, "/", { post: String(picked._id) })).status).toBe(403);
    expect(await counts("otherTeacher")).toBe(0);
    expect(await counts("student")).toBe(1);
    expect(await counts("teacher")).toBe(1);
  });
});
