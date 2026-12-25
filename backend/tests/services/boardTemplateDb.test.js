/**
 * 보드 문서·보드 템플릿과 보드 내려받기·올리기(#2822)를 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「템플릿과 파일에 사람·응답·파일 키가 실리지 않는다」, 「문서는 고르지 않으면 실리지 않는다」,
 * 「내려받은 파일을 올리면 같은 보드가 된다」, 「이름 검사가 문서 본문 전체를 본다」, 「권한 없는 사람은 저장·내려받기를 못 한다」다.
 * 자료는 지어낸 것만 쓴다(tests/fixtures/boardTemplateSample.js, templateRoundTripForms.js).
 */
jest.mock("../../src/models/Template.js", () => require("../helpers/rootTemplateModel.js").mockTemplateModule());
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false, sendAutoNotification: async () => [] }));
jest.mock("../../src/services/boardChat.js", () => ({ syncBoardChatParticipants: async () => {}, deactivateBoardChatRoom: async () => {} }));
jest.mock("../../src/services/formAiChat.js", () => ({
  ...jest.requireActual("../../src/services/formAiChat.js"),
  assertNewAiChatFieldsAllowed: async () => {},
}));

import { AltForm, AltSheet, AltSheetRow, Board, Post, User } from "../../src/models/index.js";
import * as templates from "../../src/controllers/templates.js";
import * as edits from "../../src/controllers/templateEdit.js";
import * as templateFiles from "../../src/controllers/templateFiles.js";
import * as boardFiles from "../../src/controllers/boardFiles.js";
import { BOARD_MODES, BOARD_NOTIFICATION_EVENTS, BOARD_ROLE_GROUPS, BOARD_TYPES, BOARD_VIEW_MODES } from "../../src/services/templateConverter/board.js";
import { withoutFileUrls } from "../../src/services/templateConverter/fileUrls.js";
import { reservationForm } from "../fixtures/templateRoundTripForms.js";
import { BOARD_FILES, BOARD_PEOPLE, boardPosts, boardSettings } from "../fixtures/boardTemplateSample.js";
import { HOME, OTHER, addSchool, call, oid, packWorld, person, plain } from "../helpers/packWorld.js";

const world = packWorld();
/** 원본 학원의 사람·파일·학교·날짜. 다른 학원에 만든 보드와 템플릿·파일에 있으면 안 된다. */
const LEAKS = new RegExp(`${BOARD_PEOPLE.source}|${BOARD_FILES.source}|sample-teacher-0|시험교사0|sample-room-rules|2031-03-02|samplehs|시험 응답|시험 댓글`);
const BOARD_MODELS = [AltForm, AltSheet, AltSheetRow, Board, Post];

let school;
let manager;
let maker;
let source;
let activity;
let appActivity;
let posts;
let otherSchool;
let otherManager;

beforeEach(async () => {
  for (const academyId of [HOME, OTHER]) for (const model of BOARD_MODELS) await model(academyId).deleteMany({});
  school = world.source.school;
  manager = world.source.manager;
  maker = { ...person(HOME, "sample-maker", "member"), userName: "시험만든이" };
  source = await Board(HOME).create({
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    scope: "season",
    season: world.source.season._id,
    seasonYear: "2031학년도",
    seasonTerm: "1학기",
    slug: "sample-club",
    creator: maker._id,
    creatorId: maker.userId,
    creatorName: maker.userName,
    syllabus: oid(),
    ...boardSettings(HOME),
  });
  const file = reservationForm(HOME);
  const formOf = (extra) => AltForm(HOME).create({ board: source._id, school: school._id, creator: maker._id, creatorId: maker.userId, creatorName: maker.userName, ...file, isDraft: false, fields: file.fields.map((field, index) => ({ _id: `field-${index}`, ...field })), ...extra });
  activity = await formOf({});
  appActivity = await formOf({ title: "[시험] 웹앱", kind: "app", fields: [] });
  const sheet = await AltSheet(HOME).create({ form: activity._id, board: source._id, school: school._id, name: activity.title });
  await AltSheetRow(HOME).collection.insertOne({ sheet: sheet._id, form: activity._id, board: source._id, data: { "field-1": "시험 응답" }, isActive: true });
  posts = [];
  for (const [index, post] of boardPosts(HOME).entries())
    posts.push(await Post(HOME).create({ board: source._id, author: maker._id, authorId: `sample-author-${index}`, authorName: `시험저자${index}`, ...post, createdAt: new Date(2031, 2, 1 + index) }));
  otherSchool = await addSchool(OTHER);
  otherManager = person(OTHER, "other-manager", "manager", [otherSchool]);
});

const ids = (docs) => docs.map((doc) => String(doc._id));
const saveBoard = (user, extra = {}) => call(templates.create, user, { body: { kind: "board", source: String(source._id), scope: "global", acceptNameCheck: true, ...extra } });
const savePost = (user, post, extra = {}) => call(templates.create, user, { body: { kind: "boardPost", source: String(post._id), ...extra } });
const apply = (user, templateId, body) => call(templates.apply, user, { params: { _id: String(templateId) }, body });
const download = (user, body = {}, boardId = source._id) => call(boardFiles.download, user, { params: { _id: String(boardId) }, body });
const upload = (user, file, extra = {}) => call(boardFiles.upload, user, { body: { school: String(otherSchool._id), file, ...extra } });
const stored = (templateId) => world.Template.findById(templateId).select("+localPeople").lean();
/** 그 학원에 만들어진 보드 하나와 그 활동·문서. 견줄 때 달라지는 번호·시각은 뺀다. */
const boardIn = async (academyId, boardId) => {
  const board = plain(await Board(academyId).findById(boardId).lean());
  const forms = plain(await AltForm(academyId).find({ board: boardId }).sort({ createdAt: 1 }).lean());
  const docs = plain(await Post(academyId).find({ board: boardId }).sort({ _id: 1 }).lean());
  return { board, forms, docs };
};
/** 두 보드를 견줄 모양: 번호·시각·주소 조각·칸 id를 빼고 남는 것. */
const shapeOf = ({ board, forms, docs }) => {
  const strip = (value) =>
    JSON.parse(JSON.stringify(value, (key, inner) => (["_id", "createdAt", "updatedAt", "__v", "slug", "board", "sheet", "name", "fieldId"].includes(key) ? undefined : inner)));
  return strip({ board, forms, docs });
};

describe("보드를 템플릿으로 저장했다가 다른 학원에서 적용", () => {
  test("설정·활동·문서가 같고, 사람·응답·파일 키·학기 연결이 없다", async () => {
    const saved = await saveBoard(manager, { posts: ids(posts) });
    expect(saved.status).toBe(200);
    expect(saved.body.template).toMatchObject({ kind: "board", title: "[시험] 동아리 보드", description: "동아리 활동을 모으는 보드", scope: "global" });
    const kept = await stored(saved.body.template._id);
    expect(JSON.stringify(kept.payload)).not.toMatch(LEAKS);
    expect(JSON.stringify(kept.payload)).not.toContain(HOME);
    expect(kept.localPeople).toBeUndefined();

    const { status, body } = await apply(otherManager, kept._id, { school: String(otherSchool._id) });
    expect(status).toBe(200);
    expect(body.counts).toEqual({ activities: 1, posts: 2 });
    const made = await boardIn(OTHER, body.board._id);
    const settings = boardSettings(HOME);
    const me = { user: String(otherManager._id), userId: otherManager.userId, userName: otherManager.userName };
    expect(made.board).toMatchObject({
      school: String(otherSchool._id),
      schoolId: otherSchool.schoolId,
      scope: "school",
      name: settings.name,
      description: settings.description,
      boardType: "official",
      boardMode: "alt",
      contentViewMode: "blog",
      coverColor: settings.coverColor,
      chatIcon: "menuBook",
      chatEnabled: true,
      notificationEvents: settings.notificationEvents,
      members: { groups: settings.members.groups, users: [me] },
      writers: { groups: settings.writers.groups, users: [me] },
      creatorId: "other-manager",
      altBoardRole: { [String(otherManager._id)]: "admin" },
      postCount: 0,
    });
    for (const key of ["season", "seasonYear", "seasonTerm", "syllabus", "coverImage", "permissionRead"]) expect(made.board[key]).toBeUndefined();

    const file = reservationForm(HOME);
    expect(made.forms).toHaveLength(1);
    expect(made.forms[0]).toMatchObject({ title: file.title, description: file.description, isDraft: true, kind: "form", creatorId: "other-manager" });
    expect(made.forms[0].fields.map((field) => [field.label, field.type])).toEqual(file.fields.map((field) => [field.label, field.type]));
    expect(await AltSheet(OTHER).countDocuments({ board: made.board._id })).toBe(1);
    expect(await AltSheetRow(OTHER).countDocuments({})).toBe(0);

    const [intro, rules] = boardPosts(HOME);
    expect(made.docs.map((doc) => doc.title).sort()).toEqual([intro.title, rules.title].sort());
    const introMade = made.docs.find((doc) => doc.title === intro.title);
    expect(introMade).toMatchObject({ content: withoutFileUrls(intro.content), category: "안내", isPinned: true, isDraft: true, authorId: "other-manager", viewCount: 0, attachments: [], postType: "general" });
    expect(introMade.content).toContain("![모임 사진]()");
    expect(introMade.permissionRead).toBeUndefined();

    expect(JSON.stringify(made)).not.toMatch(LEAKS);
    expect(JSON.stringify(made)).not.toContain(HOME);
    expect((await stored(kept._id)).useCount).toBe(1);
  });

  test("문서는 고르지 않으면 실리지 않는다. 활동은 고르지 않으면 모두 실린다(웹앱 활동은 빼고)", async () => {
    const saved = await saveBoard(manager);
    const { payload } = await stored(saved.body.template._id);
    expect(payload.posts).toEqual([]);
    expect(payload.activities.map((one) => one.title)).toEqual(["[시험] 강의실 신청"]);
    const { body } = await apply(otherManager, saved.body.template._id, { school: String(otherSchool._id) });
    expect(await Post(OTHER).countDocuments({ board: body.board._id })).toBe(0);
    expect(await AltForm(OTHER).countDocuments({ board: body.board._id })).toBe(1);
  });

  test("고른 것만 실린다: 활동을 빼고 문서 하나만", async () => {
    const saved = await saveBoard(manager, { activities: [], posts: [String(posts[1]._id)] });
    const { payload } = await stored(saved.body.template._id);
    expect(payload.activities).toEqual([]);
    expect(payload.posts.map((one) => one.title)).toEqual(["[시험] 활동 규칙"]);
  });

  test("이 보드의 것이 아닌 활동·문서, 웹앱 활동, 남의 초안은 고를 수 없다(400). 아무것도 저장하지 않는다", async () => {
    const elsewhere = await Post(HOME).create({ board: oid(), author: manager._id, authorId: "x", authorName: "x", title: "다른 보드 글", content: "글" });
    const othersDraft = await Post(HOME).create({ board: source._id, author: maker._id, authorId: "sample-author-9", authorName: "시험저자9", title: "남의 초안", content: "비밀", isDraft: true });
    for (const extra of [{ posts: [String(elsewhere._id)] }, { posts: [String(othersDraft._id)] }, { activities: [String(appActivity._id)] }, { activities: [String(oid())] }, { activities: "all" }, { posts: [3] }]) {
      expect((await saveBoard(manager, extra)).status).toBe(400);
    }
    expect(await world.Template.countDocuments({})).toBe(0);
    // 내가 쓴 초안은 고를 수 있다.
    const mine = await Post(HOME).create({ board: source._id, author: manager._id, authorId: manager.userId, authorName: manager.userName, title: "내 초안", content: "글", isDraft: true });
    expect((await saveBoard(manager, { posts: [String(mine._id)] })).status).toBe(200);
  });

  test("이름을 정할 수 있고, 그 학교의 보드와 겹치면 겹치지 않게 붙인다", async () => {
    const { body: saved } = await saveBoard(manager);
    const target = { school: String(otherSchool._id) };
    const names = [];
    for (const title of [undefined, undefined, "[시험] 새 이름", "[시험] 새 이름"]) names.push((await apply(otherManager, saved.template._id, { ...target, ...(title ? { title } : {}) })).body.board.name);
    expect(names).toEqual(["[시험] 동아리 보드", "[시험] 동아리 보드 (2)", "[시험] 새 이름", "[시험] 새 이름 (2)"]);
    expect(new Set((await Board(OTHER).find({}).lean()).map((board) => board.slug)).size).toBe(4);
  });

  test("보드를 만들 수 없는 사람은 적용하지 못한다. 학교 관리자가 아니면 공식 보드가 되지 않는다", async () => {
    const { body: saved } = await saveBoard(manager);
    const stranger = person(OTHER, "other-stranger", "member");
    expect((await apply(stranger, saved.template._id, { school: String(otherSchool._id) })).status).toBe(403);
    expect((await apply(otherManager, saved.template._id, {})).status).toBe(400);
    expect((await apply(otherManager, saved.template._id, { school: String(oid()) })).status).toBe(404);
    expect(await Board(OTHER).countDocuments({})).toBe(0);

    const open = await addSchool(OTHER, { boardCreationPermission: { teacher: true, student: false } });
    const teacher = person(OTHER, "other-teacher", "member");
    const { Registration } = await import("../../src/models/index.js");
    await Registration(OTHER).collection.insertOne({ user: teacher._id, schoolId: open.schoolId, season: oid(), role: "teacher", isActivated: true });
    const { status, body } = await apply(teacher, saved.template._id, { school: String(open._id) });
    expect(status).toBe(200);
    expect(body.board.boardType).toBe("user");
  });

  test("만들다 실패하면 반쪽 보드가 남지 않는다", async () => {
    const { body: saved } = await saveBoard(manager, { posts: ids(posts) });
    // 받는 쪽 검사에 걸리는 활동(퀴즈 모드와 평가 모드를 함께 켬)을 본문 둘째 자리에 넣는다.
    const kept = await stored(saved.template._id);
    const broken = { ...kept.payload.activities[0], title: "[시험] 틀린 활동", settings: { quizMode: true, assessmentMode: true } };
    await world.Template.updateOne({ _id: kept._id }, { $set: { "payload.activities": [kept.payload.activities[0], broken] } });
    const { status } = await apply(otherManager, kept._id, { school: String(otherSchool._id) });
    expect(status).toBe(400);
    for (const model of [Board, AltForm, AltSheet, Post]) expect(await model(OTHER).countDocuments({})).toBe(0);
    expect((await stored(kept._id)).useCount || 0).toBe(0);
  });
});

describe("권한", () => {
  test("보드를 관리할 수 없는 사람은 보드를 템플릿으로 저장하지도 내려받지도 못한다", async () => {
    const stranger = person(HOME, "sample-stranger", "member");
    const member = { ...person(HOME, "sample-member-1", "member"), _id: source.members.users[0].user };
    for (const user of [stranger, member]) {
      expect((await saveBoard(user, { scope: "private" })).status).toBe(403);
      expect((await download(user)).status).toBe(403);
    }
    expect((await saveBoard(maker, { scope: "private" })).status).toBe(200);
    expect((await download(maker)).status).toBe(200);
    expect((await saveBoard(manager, { source: String(oid()) })).status).toBe(404);
    expect((await download(manager, {}, oid())).status).toBe(404);
    expect(await world.Template.countDocuments({})).toBe(1);
  });

  test("문서는 그 문서를 고칠 수 있는 사람만 템플릿으로 저장한다: 작성자, 공개된 문서면 학교 관리자", async () => {
    const stranger = person(HOME, "sample-stranger", "member");
    expect((await savePost(stranger, posts[0])).status).toBe(403);
    expect((await savePost(maker, posts[0])).status).toBe(200);
    expect((await savePost(manager, posts[0])).status).toBe(200);
    const draft = await Post(HOME).create({ board: source._id, author: maker._id, authorId: "a", authorName: "a", title: "초안", content: "글", isDraft: true });
    expect((await savePost(manager, draft)).status).toBe(403);
    expect((await savePost(maker, { _id: oid() })).status).toBe(404);
  });

  test("다른 학원의 「나만」·「아카데미」 보드 템플릿은 보이지 않는다(404)", async () => {
    for (const scope of ["private", "school"]) {
      const { body } = await saveBoard(manager, { scope });
      expect((await apply(otherManager, body.template._id, { school: String(otherSchool._id) })).status).toBe(404);
      expect((await call(templates.findOne, otherManager, { params: { _id: body.template._id } })).status).toBe(404);
    }
  });
});

describe("보드 문서 템플릿", () => {
  test("저장: 제목·본문(그림 자리는 빔)·분류·고정만 담긴다. 설명은 본문의 첫머리다", async () => {
    const { status, body } = await savePost(maker, posts[0]);
    expect(status).toBe(200);
    expect(body.template).toMatchObject({ kind: "boardPost", title: "[시험] 동아리 소개", scope: "private" });
    expect(body.template.description).toMatch(/^동아리 소개 매주 수요일에 모입니다\./);
    const kept = await stored(body.template._id);
    expect(Object.keys(kept.payload).sort()).toEqual(["category", "content", "isPinned", "title"]);
    expect(JSON.stringify(kept)).not.toMatch(new RegExp(`${BOARD_FILES.source}|sample-author|시험저자|sample-member`));
  });

  test("적용: 그 보드에 초안 문서가 생긴다. 작성자는 적용한 사람이고 글 수는 늘지 않는다", async () => {
    const { body: saved } = await savePost(maker, posts[0], { scope: "global", acceptNameCheck: true });
    const target = await Board(OTHER).create({ school: otherSchool._id, schoolId: otherSchool.schoolId, schoolName: otherSchool.schoolName, name: "받는 보드", slug: "target", creator: oid() });
    const { status, body } = await apply(otherManager, saved.template._id, { board: String(target._id), title: "[시험] 새 문서" });
    expect(status).toBe(200);
    const made = plain(await Post(OTHER).findById(body.post._id).lean());
    expect(made).toMatchObject({ board: String(target._id), title: "[시험] 새 문서", content: withoutFileUrls(posts[0].content), category: "안내", isDraft: true, isActive: true, authorId: "other-manager", attachments: [] });
    expect(JSON.stringify(made)).not.toMatch(LEAKS);
    expect((await Board(OTHER).findById(target._id).lean()).postCount).toBe(0);
    expect((await stored(saved.template._id)).useCount).toBe(1);
  });

  test("적용: 그 보드에 글을 쓸 수 없는 사람은 못 한다. 보드가 없으면 404", async () => {
    const { body: saved } = await savePost(maker, posts[0], { scope: "global", acceptNameCheck: true });
    const target = await Board(OTHER).create({ school: otherSchool._id, schoolId: otherSchool.schoolId, schoolName: otherSchool.schoolName, name: "받는 보드", slug: "target", creator: oid() });
    expect((await apply(person(OTHER, "other-stranger", "member"), saved.template._id, { board: String(target._id) })).status).toBe(403);
    expect((await apply(otherManager, saved.template._id, { board: String(oid()) })).status).toBe(404);
    expect((await apply(otherManager, saved.template._id, {})).status).toBe(400);
    expect(await Post(OTHER).countDocuments({})).toBe(0);
  });

  test("내용 바꾸기: 작성자가 같은 종류의 문서로 본문을 다시 담으면 버전이 오른다", async () => {
    const { body: saved } = await savePost(maker, posts[0]);
    const { status, body } = await call(edits.update, maker, { params: { _id: saved.template._id }, body: { source: String(posts[1]._id) } });
    expect(status).toBe(200);
    expect(body.template.revision).toBe(2);
    expect((await stored(saved.template._id)).payload).toEqual({ title: "[시험] 활동 규칙", content: posts[1].content, isPinned: false });
    // 작성자가 아니면 못 고친다.
    expect((await call(edits.update, manager, { params: { _id: saved.template._id }, body: { title: "x" } })).status).toBe(404);
  });
});

describe("이름 검사", () => {
  beforeEach(async () => {
    await User(HOME).collection.insertOne({ userId: "sample-student-77", userName: "나래울" });
  });

  test("문서 본문 전체를 본다: 긴 본문 맨 끝의 이름·연락처, 본문 속에 통째로 든 그림 뒤의 글도 찾는다", async () => {
    const long = `${"동아리 활동을 기록합니다.\n".repeat(4000)}![그림](data:image/png;base64,${"A1b2".repeat(3000)})\n담당: 나래울 010-1234-5678`;
    const doc = await Post(HOME).create({ board: source._id, author: maker._id, authorId: "a", authorName: "a", title: "긴 문서", content: long });
    const stopped = await savePost(maker, doc, { scope: "school" });
    expect(stopped.status).toBe(409);
    expect(stopped.body.nameCheck.findings.map((one) => `${one.type}:${one.text}`).sort()).toEqual(["phone:010-1234-5678", "userName:나래울"]);
    expect(await world.Template.countDocuments({})).toBe(0);
    expect((await savePost(maker, doc, { scope: "school", acceptNameCheck: true })).status).toBe(200);
    expect((await savePost(maker, doc, { scope: "private" })).status).toBe(200);
  });

  test("보드 템플릿에 담긴 문서의 본문도 본다", async () => {
    const doc = await Post(HOME).create({ board: source._id, author: manager._id, authorId: "a", authorName: "a", title: "명단", content: `${"줄\n".repeat(500)}연락: sample@example.com` });
    const stopped = await saveBoard(manager, { scope: "school", acceptNameCheck: undefined, posts: [String(doc._id)] });
    expect(stopped.status).toBe(409);
    expect(stopped.body.nameCheck.findings.map((one) => one.text)).toContain("sample@example.com");
    // 문서를 담지 않으면 걸리지 않는다.
    expect((await saveBoard(manager, { scope: "school", acceptNameCheck: undefined })).status).toBe(200);
  });
});

describe("보드 내려받기·올리기", () => {
  test("파일은 템플릿 파일 형식이고 사람·응답·파일 키·학원이 없다. 문서는 고르지 않으면 실리지 않는다", async () => {
    const { status, body } = await download(manager);
    expect(status).toBe(200);
    expect(Object.keys(body.file).sort()).toEqual(["description", "format", "kind", "locale", "payload", "title", "version"]);
    expect(body.file).toMatchObject({ format: "altsis-template", kind: "board", version: 1, title: "[시험] 동아리 보드" });
    expect(body.file.payload.posts).toEqual([]);
    expect(body.file.payload.activities).toHaveLength(1);
    const text = JSON.stringify((await download(manager, { posts: ids(posts) })).body.file);
    expect(text).not.toMatch(LEAKS);
    expect(text).not.toContain(HOME);
    expect(await world.Template.countDocuments({})).toBe(0);
  });

  test("내려받은 파일을 올리면 같은 보드가 된다(템플릿으로 적용한 것과 같다)", async () => {
    const picks = { posts: ids(posts) };
    const { body: saved } = await saveBoard(manager, picks);
    const viaTemplate = await boardIn(OTHER, (await apply(otherManager, saved.template._id, { school: String(otherSchool._id) })).body.board._id);
    const { body: downloaded } = await download(manager, picks);
    const uploaded = await upload(otherManager, plain(downloaded.file), { name: "[시험] 올린 보드" });
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.counts).toEqual({ activities: 1, posts: 2 });
    const viaFile = await boardIn(OTHER, uploaded.body.board._id);
    expect(viaFile.board.name).toBe("[시험] 올린 보드");
    expect(shapeOf(viaFile)).toEqual(shapeOf(viaTemplate));
    // 올린 보드를 다시 내려받아도 본문이 같다(칸 id만 다르다).
    const again = (await download(otherManager, { posts: viaFile.docs.map((doc) => doc._id) }, viaFile.board._id)).body.file.payload;
    const strip = (payload) => JSON.parse(JSON.stringify(payload, (key, inner) => (["_id", "fieldId", "name", "isDraft"].includes(key) ? undefined : inner)));
    expect({ ...strip(again), posts: strip(again).posts.sort((a, b) => a.title.localeCompare(b.title)) }).toEqual({ ...strip(downloaded.file.payload), posts: strip(downloaded.file.payload).posts.sort((a, b) => a.title.localeCompare(b.title)) });
  });

  test("파일에 사람·파일 키·학기 연결을 적어 올려도 보드에 남지 않는다", async () => {
    const { body } = await download(manager, { posts: ids(posts) });
    const file = plain(body.file);
    Object.assign(file.payload, { scope: "season", season: String(oid()), coverImage: `https://x.s3.amazonaws.com/${HOME}/boards/sample-cover.png`, creatorId: "sample-maker", members: { groups: { teacher: true }, users: [{ user: String(oid()), userId: "sample-member-1", userName: "시험멤버1" }] } });
    file.payload.posts[0] = { ...file.payload.posts[0], authorName: "시험저자0", attachments: [{ key: `${HOME}/posts/sample-plan.pdf`, fileName: "sample-plan.pdf" }], content: `${file.payload.posts[0].content}\n![x](https://a.example/api/posts/file/view?key=${HOME}%2Fposts%2Fsample-photo.png)` };
    const { status, body: made } = await upload(otherManager, file);
    expect(status).toBe(200);
    const board = await boardIn(OTHER, made.board._id);
    expect(JSON.stringify(board)).not.toMatch(LEAKS);
    expect(board.board).toMatchObject({ scope: "school", members: { groups: { manager: false, teacher: true, student: false, parent: false } } });
    expect(board.board.coverImage).toBeUndefined();
  });

  test("틀린 파일은 400이고 아무것도 만들지 않는다", async () => {
    const { body } = await download(manager);
    const good = plain(body.file);
    const wrong = [
      "글자",
      {},
      { format: "altsis-template", kind: "board", payload: {} },
      { ...good, kind: "boardActivity" },
      { ...good, kind: "unknown" },
      { ...good, version: 99 },
      { ...good, payload: { ...good.payload, contentViewMode: "grid" } },
      { ...good, payload: { ...good.payload, posts: [{ title: "제목" }] } },
      { ...good, payload: { ...good.payload, activities: [{ kind: "app", fields: [] }] } },
      good.payload,
      reservationForm(OTHER),
    ];
    for (const file of wrong) expect((await upload(otherManager, file)).status).toBe(400);
    expect((await upload(otherManager, null)).status).toBe(400);
    expect((await call(boardFiles.upload, otherManager, { body: { file: good } })).status).toBe(400);
    expect((await upload(otherManager, good, { name: "가".repeat(121) })).status).toBe(400);
    for (const model of [Board, AltForm, Post]) expect(await model(OTHER).countDocuments({})).toBe(0);
  });

  test("보드를 만들 수 없는 사람은 올리지 못한다", async () => {
    const { body } = await download(manager);
    expect((await upload(person(OTHER, "other-stranger", "member"), plain(body.file))).status).toBe(403);
    expect((await upload(otherManager, plain(body.file), { school: String(oid()) })).status).toBe(404);
    expect(await Board(OTHER).countDocuments({})).toBe(0);
  });

  test("보드 파일·문서 템플릿 파일은 템플릿으로도 올릴 수 있다(받기 검사를 거친다)", async () => {
    const { body } = await download(manager, { posts: ids(posts) });
    const asTemplate = await call(templateFiles.upload, otherManager, { body: { file: plain(body.file), scope: "private" } });
    expect(asTemplate.status).toBe(200);
    expect(asTemplate.body.template).toMatchObject({ kind: "board", title: "[시험] 동아리 보드" });
    const { body: savedPost } = await savePost(maker, posts[0]);
    const postFile = (await call(templateFiles.download, maker, { params: { _id: savedPost.template._id } })).body.file;
    expect(postFile).toMatchObject({ format: "altsis-template", kind: "boardPost" });
    expect((await call(templateFiles.upload, otherManager, { body: { file: plain(postFile), scope: "private" } })).status).toBe(200);
  });
});

describe("목록과 모델", () => {
  test("목록에는 본문 대신 조각만 온다: 보드는 담긴 활동·문서의 이름, 문서는 본문이 없다", async () => {
    await saveBoard(manager, { scope: "school", posts: ids(posts) });
    await savePost(manager, posts[0], { scope: "school", acceptNameCheck: true });
    const { body } = await call(templates.find, manager, { query: { kind: "board,boardPost" } });
    const board = body.templates.find((one) => one.kind === "board");
    const post = body.templates.find((one) => one.kind === "boardPost");
    expect(board.peek.activities).toEqual([{ title: "[시험] 강의실 신청" }]);
    expect(board.peek.posts).toEqual([{ title: "[시험] 동아리 소개" }, { title: "[시험] 활동 규칙" }]);
    expect(board.payload).toBeUndefined();
    expect(post.peek).toEqual({ category: "안내" });
    expect(post.payload).toBeUndefined();
    expect(post.can).toEqual({ edit: true, remove: true });
  });

  test("모델의 허용값과 변환기의 목록이 같다(한쪽에만 더하면 떨어진다)", () => {
    const { schema } = Board(HOME);
    expect(schema.path("boardMode").enumValues).toEqual([...BOARD_MODES]);
    expect(schema.path("boardType").enumValues).toEqual([...BOARD_TYPES]);
    expect(schema.path("contentViewMode").enumValues).toEqual([...BOARD_VIEW_MODES]);
    const groups = Object.keys(schema.path("members").schema.paths).filter((key) => key.startsWith("groups.")).map((key) => key.slice(7));
    expect(groups.sort()).toEqual([...BOARD_ROLE_GROUPS].sort());
    const events = Object.keys(schema.path("notificationEvents").schema.paths).filter((key) => key !== "_id");
    expect(events.sort()).toEqual([...BOARD_NOTIFICATION_EVENTS].sort());
  });
});
