/**
 * 보드 문서·보드 변환기(#2822)의 순수 시험: 쓰임마다 무엇을 싣고 빼는지.
 * 가장 중요한 것은 「템플릿 쓰임에는 사람·파일 키·학기 연결이 실리지 않는다」와 「받을 때 모르는 키·사람·파일 주소를 버린다」다.
 */
import { exportForTransfer, importFromTransfer } from "../../src/services/templateConverter/index.js";
import { exportBoard, importBoard } from "../../src/services/templateConverter/board.js";
import { exportBoardPost, importBoardPost } from "../../src/services/templateConverter/boardPost.js";
import { withoutFileUrls } from "../../src/services/templateConverter/fileUrls.js";
import { filesLeftBehind } from "../../src/services/templateConverter/leftBehind.js";
import { readTemplateFile, exportTemplateFile } from "../../src/services/templateConverter/templateFile.js";
import { reservationForm } from "../fixtures/templateRoundTripForms.js";
import { BOARD_FILES, BOARD_PEOPLE, boardPosts, boardSettings, postContent } from "../fixtures/boardTemplateSample.js";

const HOME = "sample-academy";
const board = () => ({ _id: "b1", school: "s1", schoolId: "samplehs", schoolName: "시험학교", scope: "season", season: "se1", seasonYear: "2031학년도", seasonTerm: "1학기", creator: "u1", creatorId: "sample-maker", creatorName: "시험만든이", syllabus: "sy1", altBoardRole: { u1: "admin" }, slug: "x", ...boardSettings(HOME) });
const post = (index = 0) => ({ _id: `p${index}`, board: "b1", author: "u9", authorId: `sample-author-${index}`, authorName: `시험저자${index}`, authorProfile: `${HOME}/profiles/x.png`, revision: 3, lastEditorName: "시험저자9", surveys: [{ title: "설문", questions: [] }], ...boardPosts(HOME)[index] });
const activity = () => ({ _id: "f1", ...reservationForm(HOME) });
const source = () => ({ board: board(), activities: [activity()], posts: [post(0), post(1)] });

describe("본문 속 파일 주소", () => {
  test("파일 보기 주소와 S3 주소를 비우고 그림 자리는 남긴다. 밖의 주소는 그대로 둔다", () => {
    const text = withoutFileUrls(postContent(HOME));
    expect(text).not.toMatch(BOARD_FILES);
    expect(text).not.toContain(HOME);
    expect(text).toContain("![모임 사진]()");
    expect(text).toContain('<img src="" alt="계획">');
    expect(text).toContain("![밖의 그림](https://example.com/pictures/open.png)");
    expect(text).toContain("매주 수요일에 모입니다.");
  });
  test("주소만 적힌(앞에 사이트가 없는) 파일 보기 주소도 비운다. 글이 아니면 그대로 돌려준다", () => {
    expect(withoutFileUrls("![a](/api/posts/file/view?key=x%2Fposts%2Fy.png) 끝")).toBe("![a]() 끝");
    expect(withoutFileUrls(undefined)).toBeUndefined();
  });
});

describe("담기지 않는 파일의 수", () => {
  const file = "/api/posts/file/view?key=x%2Fposts%2Fy.png";
  test("본문·안내 글 속 그림과 첨부를 센다. 밖의 그림은 담기므로 세지 않는다", () => {
    const posts = [{ content: `![a](${file}) ![b](https://example.com/b.png)`, attachments: [{ key: "k" }] }];
    const activities = [{ fields: [{ content: `<img src="${file}">` }, { attachments: [{ key: "k" }, { key: "l" }] }, {}] }];
    expect(filesLeftBehind({ posts })).toBe(2);
    expect(filesLeftBehind({ activities, posts })).toBe(5);
    expect(filesLeftBehind({ posts: [{ content: "글만" }] })).toBe(0);
  });
});

describe("보드 문서", () => {
  test("템플릿: 제목·본문·분류·고정만 싣는다. 작성자·대상 사람·첨부·조회수·설문·본문 속 파일 주소는 없다", () => {
    const exported = exportBoardPost(post(0), "template");
    expect(Object.keys(exported).sort()).toEqual(["category", "content", "isPinned", "title"]);
    expect(exported).toMatchObject({ title: "[시험] 동아리 소개", category: "안내", isPinned: true });
    expect(JSON.stringify(exported)).not.toMatch(new RegExp(`${BOARD_PEOPLE.source}|${BOARD_FILES.source}|${HOME}|viewCount|surveys`));
  });
  test("복제: 본문(그림 주소 그대로)·읽기 범위(사람 포함)·첨부를 싣고 분류는 싣지 않는다", () => {
    const exported = exportBoardPost(post(0), "clone");
    expect(Object.keys(exported).sort()).toEqual(["attachments", "content", "isPinned", "permissionRead", "title"]);
    expect(exported.content).toBe(postContent(HOME));
    expect(exported.permissionRead.users[0].userId).toBe("sample-member-4");
    expect(importBoardPost(exported, { trusted: true })).toMatchObject({ content: postContent(HOME), attachments: exported.attachments, permissionRead: exported.permissionRead });
  });
  test("받기: 파일에 적힌 사람·첨부·파일 주소·모르는 키는 버린다", () => {
    const values = importBoardPost({ title: "제목", content: postContent(HOME), isPinned: true, category: "안내", author: "u1", authorName: "시험저자0", permissionRead: { groups: { teacher: true }, users: [{ userId: "sample-member-1" }] }, attachments: [{ key: `${HOME}/posts/x.pdf` }], viewCount: 9, isDraft: false });
    expect(values).toEqual({ title: "제목", content: withoutFileUrls(postContent(HOME)), isPinned: true, category: "안내", attachments: [] });
  });
  test.each([[null], [[]], [{ title: "", content: "글" }], [{ title: "제목" }], [{ title: 3, content: "글" }], [{ title: "가".repeat(301), content: "글" }]])("받기: 틀린 문서는 거절한다 %#", (portable) => {
    expect(() => importBoardPost(portable)).toThrow("INVALID_POST");
  });
  test("모르는 쓰임은 거절한다", () => {
    expect(() => exportBoardPost(post(0), "file")).toThrow("UNKNOWN_PURPOSE");
    expect(() => exportBoard(source(), "file")).toThrow("UNKNOWN_PURPOSE");
  });
});

describe("보드", () => {
  test("템플릿: 설정과 역할 묶음, 고른 활동·문서만 싣는다", () => {
    const exported = exportForTransfer("board", source(), "template");
    expect(Object.keys(exported).sort()).toEqual(["activities", "boardMode", "boardType", "chatEnabled", "chatIcon", "contentViewMode", "coverColor", "description", "members", "name", "notificationEvents", "posts", "writers"]);
    expect(exported).toMatchObject({
      name: "[시험] 동아리 보드",
      description: "동아리 활동을 모으는 보드",
      boardType: "official",
      boardMode: "alt",
      contentViewMode: "blog",
      coverColor: "#14b8a6",
      chatIcon: "menuBook",
      chatEnabled: true,
      notificationEvents: boardSettings(HOME).notificationEvents,
      members: { groups: { manager: true, teacher: true, student: true, parent: false } },
      writers: { groups: { manager: true, teacher: true, student: false, parent: false } },
    });
    expect(exported.activities.map((one) => one.title)).toEqual(["[시험] 강의실 신청"]);
    expect(exported.posts.map((one) => one.title)).toEqual(["[시험] 동아리 소개", "[시험] 활동 규칙"]);
  });
  test("템플릿: 사람(멤버·작성 권한자·권한 예외·만든 사람·결재자·작성자), 파일 키, 학기·수업 연결이 없다", () => {
    const text = JSON.stringify(exportBoard(source(), "template"));
    expect(text).not.toMatch(BOARD_PEOPLE);
    expect(text).not.toMatch(BOARD_FILES);
    expect(text).not.toMatch(/sample-teacher-0|시험교사0|sample-room-rules|2031-03-02/);
    expect(text).not.toMatch(new RegExp(`${HOME}|samplehs|시험학교|season|syllabus|coverImage|altBoardRole|"users":\\[\\{|permissionRead|creator`));
  });
  test("템플릿: 활동 안내 칸의 글에 박힌 그림 주소도 비운다", () => {
    const withImage = { ...activity(), fields: [{ label: "안내", type: "content", content: `![표](https://altsis.example/api/posts/file/view?key=${HOME}%2Fposts%2Ft.png)` }] };
    expect(exportBoard({ board: board(), activities: [withImage] }, "template").activities[0].fields[0].content).toBe("![표]()");
    expect(exportForTransfer("boardActivity", withImage, "clone").fields[0].content).toContain("file/view");
  });
  test("복제: 학기 연결과 커버 그림을 싣는다. 멤버의 사람은 복제도 싣지 않는다(복제한 사람이 들어간다)", () => {
    const exported = exportBoard({ board: board(), posts: [post(0)] }, "clone");
    expect(exported).toMatchObject({ scope: "season", season: "se1", seasonYear: "2031학년도", seasonTerm: "1학기", coverImage: boardSettings(HOME).coverImage });
    expect(exported.members).toEqual({ groups: { manager: true, teacher: true, student: true, parent: false } });
    expect(JSON.stringify(exported)).not.toMatch(/sample-member-[123]|sample-writer|syllabus/);
    const received = importBoard(exported, { trusted: true });
    expect(received.board).toMatchObject({ scope: "season", season: "se1", coverImage: boardSettings(HOME).coverImage, chatIcon: "menuBook" });
    expect(received.posts[0].permissionRead.users[0].userId).toBe("sample-member-4");
  });
  test("받기: 파일에 적힌 학기 연결·커버 그림·사람·목록 밖의 채팅 아이콘·모르는 키는 버린다", () => {
    const portable = { ...exportBoard(source(), "template"), scope: "season", season: "se9", coverImage: "https://x.amazonaws.com/a/boards/c.png", chatIcon: "<script>", creator: "u1", members: { groups: { teacher: true }, users: [{ userId: "sample-member-1" }] }, isDefault: true, postCount: 99 };
    const { board: values, activities, posts } = importFromTransfer("board", portable);
    expect(Object.keys(values).sort()).toEqual(["boardMode", "boardType", "chatEnabled", "contentViewMode", "coverColor", "description", "members", "name", "notificationEvents", "scope", "writers"]);
    expect(values.scope).toBe("school");
    expect(values.members).toEqual({ groups: { manager: false, teacher: true, student: false, parent: false } });
    expect(activities).toHaveLength(1);
    expect(posts).toHaveLength(2);
  });
  test.each([
    ["이름 없음", { name: " " }],
    ["긴 이름", { name: "가".repeat(121) }],
    ["모르는 보기 방식", { contentViewMode: "grid" }],
    ["모르는 모드", { boardMode: "x" }],
    ["모르는 종류", { boardType: "admin" }],
    ["활동이 목록이 아님", { activities: {} }],
    ["틀린 문서", { posts: [{ title: "제목" }] }],
    ["웹앱 활동", { activities: [{ kind: "app", fields: [] }] }],
    ["긴 커버 색", { coverColor: "c".repeat(65) }],
  ])("받기: 틀린 보드는 거절한다 — %s", (_name, change) => {
    expect(() => importBoard({ ...exportBoard(source(), "template"), ...change })).toThrow();
  });
  test("내려받은 것을 다시 읽으면 본문이 같다(칸 id만 새로 붙는다)", () => {
    const payload = exportBoard(source(), "template");
    const file = exportTemplateFile({ kind: "board", locale: "ko", title: payload.name, description: payload.description, payload });
    const read = readTemplateFile(JSON.parse(JSON.stringify(file)));
    expect(read).toMatchObject({ kind: "board", locale: "ko", title: "[시험] 동아리 보드", description: "동아리 활동을 모으는 보드" });
    const stable = (value) => {
      let text = JSON.stringify(value);
      value.activities.forEach((one, a) => one.fields.forEach((field, f) => (text = text.split(field._id).join(`field#${a}-${f}`))));
      return JSON.parse(text);
    };
    const first = stable(readTemplateFile(JSON.parse(JSON.stringify(file))).payload);
    expect(stable(read.payload)).toEqual(first);
    expect({ ...first, activities: undefined }).toEqual({ ...payload, activities: undefined });
    expect(first.activities[0].fields.map((field) => field.label)).toEqual(payload.activities[0].fields.map((field) => field.label));
  });
  test("모양만으로는 보드 파일로 받지 않는다(템플릿 파일 표시가 있어야 한다)", () => {
    expect(() => readTemplateFile({ name: "보드", activities: [], posts: [] })).toThrow("INVALID_FILE");
  });
});
