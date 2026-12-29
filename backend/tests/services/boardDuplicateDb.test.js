/**
 * 보드 복제(#2822): 복제가 변환기(services/templateConverter)를 쓰도록 바뀐 뒤에도 결과가 전과 같은지 메모리 Mongo로 본다.
 * 같은 학원 안이라 그림(커버·첨부·본문 속 그림)과 학기 연결, 문서의 대상 사람은 그대로 옮기고,
 * 멤버·작성 권한자는 역할만 옮긴 뒤 복제한 사람을 넣는다. 응답은 옮기지 않는다.
 * 자료는 지어낸 것만 쓴다(tests/fixtures/boardTemplateSample.js, templateRoundTripForms.js).
 */
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false, sendAutoNotification: async () => [] }));
jest.mock("../../src/services/boardChat.js", () => ({ syncBoardChatParticipants: async () => {}, deactivateBoardChatRoom: async () => {} }));
jest.mock("../../src/services/formAiChat.js", () => ({
  ...jest.requireActual("../../src/services/formAiChat.js"),
  assertNewAiChatFieldsAllowed: async () => {},
}));

import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY as HOME } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheet, AltSheetRow, Board, Post } from "../../src/models/index.js";
import * as boards from "../../src/controllers/boards.js";
import { reservationForm } from "../fixtures/templateRoundTripForms.js";
import { boardPosts, boardSettings } from "../fixtures/boardTemplateSample.js";
import { call, oid, person, plain } from "../helpers/packWorld.js";

let school;
let season;
let maker;
let manager;
let source;
let activity;

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  for (const model of [AltForm, AltSheet, AltSheetRow, Board, Post]) await model(HOME).deleteMany({});
  school = { _id: oid(), schoolId: "samplehs", schoolName: "시험학교" };
  season = oid();
  maker = { ...person(HOME, "sample-maker", "member"), userName: "시험만든이" };
  manager = person(HOME, "sample-manager", "manager", [school]);
  source = await Board(HOME).create({
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    scope: "season",
    season,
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
  activity = await AltForm(HOME).create({ board: source._id, school: school._id, creator: maker._id, creatorId: maker.userId, creatorName: maker.userName, ...file, isDraft: false, fields: file.fields.map((field, index) => ({ _id: `field-${index}`, ...field })) });
  const sheet = await AltSheet(HOME).create({ form: activity._id, board: source._id, school: school._id, name: activity.title });
  await AltSheetRow(HOME).collection.insertOne({ sheet: sheet._id, form: activity._id, board: source._id, data: { "field-1": "시험 응답" }, isActive: true });
  for (const [index, post] of boardPosts(HOME).entries())
    await Post(HOME).create({ board: source._id, author: maker._id, authorId: `sample-author-${index}`, authorName: `시험저자${index}`, ...post, createdAt: new Date(2031, 2, 1 + index) });
});

const duplicate = (user, body = {}) => call(boards.duplicate, user, { params: { _id: String(source._id) }, body });
const copyOf = async (body) => {
  const { status, body: sent } = await duplicate(manager, body);
  expect(status).toBe(200);
  return plain(await Board(HOME).findById(sent.board._id).lean());
};
const me = () => ({ user: String(manager._id), userId: manager.userId, userName: manager.userName });

describe("보드 복제", () => {
  test("설정·학기 연결·커버 그림을 그대로 옮기고, 멤버는 역할만 옮긴 뒤 복제한 사람을 넣는다", async () => {
    const copy = await copyOf({});
    const settings = boardSettings(HOME);
    expect(copy).toMatchObject({
      school: String(school._id),
      schoolId: "samplehs",
      schoolName: "시험학교",
      scope: "season",
      season: String(season),
      seasonYear: "2031학년도",
      seasonTerm: "1학기",
      name: "[시험] 동아리 보드 (복사)",
      description: settings.description,
      creator: String(manager._id),
      creatorId: manager.userId,
      creatorName: manager.userName,
      boardMode: "alt",
      boardType: "official",
      contentViewMode: "blog",
      coverColor: settings.coverColor,
      coverImage: settings.coverImage,
      chatIcon: "menuBook",
      chatEnabled: true,
      notificationEvents: settings.notificationEvents,
      members: { groups: settings.members.groups, users: [me()] },
      writers: { groups: settings.writers.groups, users: [me()] },
      altBoardRole: { [String(manager._id)]: "admin" },
      isActive: true,
      postCount: 2,
    });
    expect(copy.slug).not.toBe("sample-club");
    // 수업 연결과 옛 권한 칸(사람 예외)은 옮기지 않는다.
    expect(copy.syllabus).toBeUndefined();
    expect(copy.permissionRead).toBeUndefined();
  });

  test("활동은 비공개로, 사람·첨부·날짜까지 옮기고 응답은 옮기지 않는다", async () => {
    const copy = await copyOf({ name: "[시험] 새 보드" });
    expect(copy.name).toBe("[시험] 새 보드");
    const forms = await AltForm(HOME).find({ board: copy._id }).lean();
    expect(forms).toHaveLength(1);
    const [form] = plain(forms);
    const file = reservationForm(HOME);
    expect(form).toMatchObject({ title: file.title, description: file.description, isDraft: true, kind: "form", creatorId: manager.userId });
    expect(form.fields.map((field) => field.label)).toEqual(file.fields.map((field) => field.label));
    expect(form.fields.map((field) => field._id)).not.toEqual(activity.fields.map((field) => field._id));
    expect(form.fields[0].attachments[0].key).toBe(`${HOME}/forms/sample-room-rules.pdf`);
    expect(form.fields[4].validation).toMatchObject({ minDate: "2031-03-02", maxDate: "2031-07-18" });
    expect(form.fields[13].approvalLine.steps[1].approver).toMatchObject({ userId: "sample-teacher-01" });
    expect(form.fields[14].circulation.users.map((user) => user.userId)).toEqual(["sample-teacher-02", "sample-teacher-03"]);
    expect(await AltSheet(HOME).countDocuments({ form: form._id })).toBe(1);
    expect(await AltSheetRow(HOME).countDocuments({ board: copy._id })).toBe(0);
  });

  test("문서는 비공개로, 고정한 것부터 옮긴다: 제목·본문(그림 주소 그대로)·고정·읽기 범위(사람 포함)·첨부. 작성자는 복제한 사람이다", async () => {
    const copy = await copyOf({});
    const posts = plain(await Post(HOME).find({ board: copy._id }).sort({ _id: 1 }).lean());
    const [intro, rules] = plain(await Post(HOME).find({ board: source._id }).sort({ _id: 1 }).lean());
    expect(posts).toHaveLength(2);
    expect(posts[0]).toMatchObject({
      title: intro.title,
      content: intro.content,
      isPinned: true,
      isDraft: true,
      isActive: true,
      author: String(manager._id),
      authorId: manager.userId,
      authorName: manager.userName,
      postType: "general",
      viewCount: 0,
      permissionRead: intro.permissionRead,
      attachments: intro.attachments,
    });
    expect(posts[1]).toMatchObject({ title: rules.title, content: rules.content, isPinned: false, isDraft: true, attachments: [] });
    // 분류·옛 대상 지정은 복제가 옮기지 않던 것이다.
    expect(posts[0].category).toBeUndefined();
    expect(posts[0].targetAudience?.users || []).toEqual([]);
    expect(posts[1].permissionRead).toBeUndefined();
  });

  test("copyForms·copyPosts가 false면 그 갈래는 옮기지 않는다", async () => {
    const copy = await copyOf({ copyForms: false, copyPosts: false });
    expect(await AltForm(HOME).countDocuments({ board: copy._id })).toBe(0);
    expect(await Post(HOME).countDocuments({ board: copy._id })).toBe(0);
    expect(copy.postCount).toBe(0);
  });

  test("보드를 관리할 수 없는 사람은 복제하지 못한다", async () => {
    const { status } = await duplicate(person(HOME, "sample-stranger", "member"));
    expect(status).toBe(403);
    expect(await Board(HOME).countDocuments({})).toBe(1);
  });
});
