/**
 * Alter의 템플릿 도구(find_templates·use_template, #2778)를 메모리 Mongo로 본다.
 * 가장 중요한 시험은 「권한 없는 템플릿은 보이지 않는다」, 「칸만 바뀌고 나머지 글자는 그대로다」, 「비공개로만 만든다」다.
 * 자료는 지어낸 것만 쓴다.
 */
jest.mock("../../../models/Template.js", () => require("../../../../tests/helpers/rootTemplateModel.js").mockTemplateModule());
const mockNotify = jest.fn(async () => []);
jest.mock("../../../services/notifications.js", () => ({ isBoardNotificationEnabled: async () => true, sendAutoNotification: (...args) => mockNotify(...args) }));
jest.mock("../../../services/boardChat.js", () => ({ syncBoardChatParticipants: async () => {}, deactivateBoardChatRoom: async () => {} }));
jest.mock("../../../services/formAiChat.js", () => ({
  ...jest.requireActual("../../../services/formAiChat.js"),
  assertNewAiChatFieldsAllowed: async () => {},
}));

import { AltForm, AltSheet, Board, Post } from "../../../models/index.js";
import findTemplates from "../defs/findTemplates.tool.js";
import useTemplate from "../defs/useTemplate.tool.js";
import { expectCardSaid } from "./helpers/cardSaid.js";
import { importFromTransfer } from "../../../services/templateConverter/index.js";
import { HOME, OTHER, oid, packWorld, person } from "../../../../tests/helpers/packWorld.js";

const world = packWorld();

const REQUEST_DOC = [
  "# 물품 구입 품의서",
  "",
  "- 일시:",
  "- 장소:",
  "",
  "## 살 것",
  "",
  "| 품명 | 수량 | 금액 |",
  "| --- | --- | --- |",
  "|  |  |  |",
  "|  |  |  |",
  "",
  "위와 같이 구입하고자 합니다.",
].join("\n");

let school;
let teacher;
let colleague;
let board;

beforeEach(async () => {
  mockNotify.mockClear();
  for (const model of [AltForm, AltSheet, Board, Post]) await model(HOME).deleteMany({});
  school = world.source.school;
  teacher = person(HOME, "sample-maker", "member");
  colleague = person(HOME, "sample-colleague", "member");
  board = await Board(HOME).create({
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    name: "행정 보드",
    slug: `docs-${oid()}`,
    creator: teacher._id,
    creatorId: teacher.userId,
    creatorName: teacher.userName,
    boardMode: "alt",
  });
});

const addTemplate = (extra = {}) => {
  const { by = teacher, payload, content = REQUEST_DOC, ...rest } = extra;
  const title = rest.title || "물품 구입 품의서";
  return world.Template.create({
    kind: "boardPost",
    title,
    description: "물품을 사기 전에 올리는 품의 틀",
    locale: "ko",
    version: 1,
    academyId: by.academyId,
    scope: "school",
    createdBy: String(by._id),
    createdByName: by.userName,
    payload: payload || { title, content, isPinned: true, category: "품의" },
    ...rest,
  });
};
const activityPayload = (settings = {}) => ({
  kind: "form",
  title: "도서 신청",
  description: "",
  fields: [
    { _id: "f1", label: "책 이름", type: "text", required: true, order: 0 },
    { _id: "f2", label: "까닭", type: "textarea", required: false, order: 1 },
  ],
  settings,
});

const ctxOf = (user = teacher, extra = {}) => ({
  academyId: user.academyId,
  user,
  school,
  schoolId: String(school._id),
  seasonId: String(world.source.season._id),
  season: world.source.season,
  registration: { role: "teacher" },
  mode: "chat",
  userMessage: "우리 학교 품의서 템플릿으로 써 줘",
  heard: "",
  ...extra,
});
const find = (args, ctx = ctxOf()) => findTemplates.handler(ctx, args);
const titles = (out) => out.templates.map((one) => one.title);
const values = [
  { slot: 1, value: "3월 2일" },
  { slot: 3, value: "연필" },
  { slot: 4, value: "20자루" },
];

describe("find_templates: 보이는 것만 찾는다", () => {
  test("동료의 「나만」, 다른 학원의 「나만」·「아카데미」는 이름으로도 id로도 보이지 않는다", async () => {
    const outsider = person(OTHER, "sample-outsider", "member");
    const hidden = [
      await addTemplate({ title: "품의서 동료 비밀", by: colleague, scope: "private" }),
      await addTemplate({ title: "품의서 남의 비밀", by: outsider, scope: "private" }),
      await addTemplate({ title: "품의서 남의 학원", by: outsider, scope: "school" }),
    ];
    await addTemplate({ title: "품의서 우리 것" });
    expect(titles(await find({ query: "품의서" }))).toEqual(["품의서 우리 것"]);
    for (const one of hidden) {
      const byId = await find({ query: String(one._id) });
      expect(byId.templates).toEqual([]);
      expect(byId.document).toBeUndefined();
      expect((await useTemplate.propose(ctxOf(), { template: String(one._id), values: [] })).error).toBe("INVALID_INPUT");
    }
  });

  test("관리자 양식 템플릿은 학교 관리자에게만 보이고, 읽지 않고 고르는 화면을 알려 준다", async () => {
    await addTemplate({ title: "주간 시간표", kind: "timetable", payload: { type: "timetable", data: [] } });
    expect(titles(await find({ query: "주간 시간표" }))).toEqual([]);
    const out = await find({ query: "주간 시간표" }, ctxOf(world.source.manager));
    expect(titles(out)).toEqual(["주간 시간표"]);
    expect(out.links).toEqual([{ kind: "page", title: "관리자 양식 열기", path: "/admin/forms" }]);
    const plan = await useTemplate.propose(ctxOf(world.source.manager), { template: out.templates[0].id });
    expect(plan).toMatchObject({ error: "INVALID_INPUT", links: [{ path: "/admin/forms" }] });
  });

  test("하나로 좁혀지면 본문과 칸 번호·이름표를 준다", async () => {
    await addTemplate();
    const out = await find({ query: "우리 학교 품의서 템플릿", ours: true });
    // 「우리 학교」까지 넣어 찾아도 품의서를 비슷한 것으로 보인다
    expect(titles(out)).toEqual(["물품 구입 품의서"]);
    const read = await find({ query: "품의서" });
    expect(read.document.slotCount).toBe(8);
    expect(read.document.text).toContain("일시: [칸 1: 일시]");
    expect(read.document.text).toContain("[칸 3: 품명]");
    expect(read.document.text).toContain("위와 같이 구입하고자 합니다.");
    expect(findTemplates.untrustedOutput).toBe(true);
  });

  test("여럿이면 목록만, 없으면 없다고 하고 비슷한 것을 준다", async () => {
    await addTemplate({ title: "물품 구입 품의서" });
    await addTemplate({ title: "행사 품의서" });
    const many = await find({ query: "품의서" });
    expect(titles(many).sort()).toEqual(["물품 구입 품의서", "행사 품의서"]);
    expect(many.document).toBeUndefined();
    const none = await find({ query: "행사 정산서" });
    expect(none.summary).toContain("맞는 템플릿이 없습니다");
    expect(titles(none)).toEqual(["행사 품의서"]);
    expect(titles(await find({ query: "급식 만족도" }))).toEqual([]);
  });

  test("「우리 학교」라고 하면 「전체」 템플릿은 맞는 것으로 보지 않는다", async () => {
    await addTemplate({ title: "품의서", scope: "global", by: person(OTHER, "sample-outsider", "member") });
    const ours = await find({ query: "품의서", ours: true });
    expect(ours.summary).toContain("우리 학교에는 맞는 템플릿이 없습니다");
    expect(ours.templates).toEqual([expect.objectContaining({ title: "품의서", scope: "전체" })]);
    expect((await find({ query: "품의서" })).document).toBeDefined();
  });

  test("학생은 쓰지 못한다", async () => {
    await addTemplate();
    const student = person(HOME, "sample-student-01", "member");
    expect(await find({ query: "품의서" }, ctxOf(student, { registration: { role: "student" } }))).toMatchObject({ templates: [], error: expect.any(String) });
  });
});

describe("use_template: 문서", () => {
  test("칸만 바뀌고 나머지는 글자 그대로이며, 비공개 초안으로만 만들고 알림이 없다", async () => {
    const template = await addTemplate();
    const ctx = ctxOf(teacher, { userMessage: "품의서 템플릿으로 써 줘. 3월 2일, 연필 20자루" });
    const plan = await useTemplate.propose(ctx, { template: "품의서", values });
    expectCardSaid(plan, "use_template");
    expect(plan.summary).toBe("「행정 보드」 보드에 템플릿 「물품 구입 품의서」로 새 문서 「물품 구입 품의서」를 비공개 초안으로 만듭니다.");
    expect(plan.card[0].fields).toEqual(
      expect.arrayContaining([
        { label: "공개", value: "비공개 초안" },
        { label: "빈칸", value: "2. 장소, 5. 금액, 6. 품명, 7. 수량, 8. 금액" },
      ])
    );
    expect(plan.card[1].fields).toEqual([
      { label: "1. 일시", value: "3월 2일" },
      { label: "3. 품명", value: "연필" },
      { label: "4. 수량", value: "20자루" },
    ]);
    expect(plan.card[0].note).not.toContain("대화에 없던 숫자");
    expect(plan.followUp).toContain("장소");
    expect(await Post(HOME).countDocuments({})).toBe(0);

    const data = useTemplate.input.parse(plan.input);
    const done = await useTemplate.commit(ctx, data, { pin: plan.pin });
    const [saved] = await Post(HOME).find({}).lean();
    const lines = REQUEST_DOC.split("\n");
    lines[2] = "- 일시: 3월 2일";
    lines[9] = "|연필|20자루|  |";
    expect(saved.content).toBe(lines.join("\n"));
    expect(saved).toMatchObject({ isDraft: true, title: "물품 구입 품의서", category: "품의", authorId: teacher.userId });
    expect(String(saved.board)).toBe(String(board._id));
    expect(mockNotify).not.toHaveBeenCalled();
    expect(done.summary).toContain("빈칸 5개");
    expect(done.links[0].path).toBe(`/boards/${board._id}/post/${saved._id}`);
    expect((await world.Template.findById(template._id).lean()).useCount).toBe(1);

    expect(await useTemplate.verify(ctx, data, done)).toEqual({ ok: true });
    await Post(HOME).updateOne({ _id: saved._id }, { $set: { content: "다른 글" } });
    expect(await useTemplate.verify(ctx, data, done)).toMatchObject({ ok: false });
  });

  test("값에 든 세로줄·줄바꿈이 표와 목록을 깨지 않는다", async () => {
    await addTemplate();
    const ctx = ctxOf();
    const plan = await useTemplate.propose(ctx, { template: "품의서", values: [{ slot: 2, value: "본관\n별관" }, { slot: 5, value: "가|나\n다" }] });
    await useTemplate.commit(ctx, plan.input, { pin: plan.pin });
    const { content } = await Post(HOME).findOne({}).lean();
    expect(content).toContain("- 장소: 본관<br>별관\n");
    expect(content).toContain("|  |  |가\\|나<br>다|\n");
    expect(content.split("\n")).toHaveLength(REQUEST_DOC.split("\n").length);
  });

  test("HTML 표 양식은 칸 서식과 바깥 글이 그대로 남는다", async () => {
    const html = '<p style="text-align:center">품의서</p><table><tbody><tr><th><p>사유</p></th><td><p style="text-align:right"></p></td></tr></tbody></table><p>끝.</p>';
    await addTemplate({ title: "서식 품의서", content: html });
    const plan = await useTemplate.propose(ctxOf(), { template: "서식 품의서", values: [{ slot: 1, value: "교구 부족" }] });
    await useTemplate.commit(ctxOf(), plan.input, { pin: plan.pin });
    const { content } = await Post(HOME).findOne({}).lean();
    expect(content).toBe(html.replace('<p style="text-align:right"></p>', '<p style="text-align:right">교구 부족</p>'));
  });

  test("대화에 없던 숫자는 카드에 밝힌다", async () => {
    await addTemplate();
    const plan = await useTemplate.propose(ctxOf(teacher, { userMessage: "품의서 템플릿으로 연필 20자루 써 줘" }), { template: "품의서", values: [{ slot: 4, value: "20자루" }, { slot: 5, value: "12,000원" }] });
    expect(plan.card[0].note).toContain("대화에 없던 숫자가 들어 있습니다: 12000.");
  });

  test("칸 값을 주지 않으면 칸을 먼저 읽게 하고, 없는 번호·겹친 번호는 카드를 만들지 않는다", async () => {
    await addTemplate();
    expect((await useTemplate.propose(ctxOf(), { template: "품의서" })).summary).toContain("find_templates");
    expect((await useTemplate.propose(ctxOf(), { template: "품의서", values: [{ slot: 9, value: "값" }] })).summary).toContain("9번 칸이 없습니다");
    expect((await useTemplate.propose(ctxOf(), { template: "품의서", values: [{ slot: 1, value: "가" }, { slot: 1, value: "나" }] })).summary).toContain("두 번");
    const blank = await useTemplate.propose(ctxOf(), { template: "품의서", values: [{ slot: 1, value: "" }] });
    expect(blank.input.values).toEqual([]);
  });

  test("맞는 템플릿이 여럿이면 고르는 카드를 내고 저장하지 않는다", async () => {
    const one = await addTemplate({ title: "물품 품의서" });
    await addTemplate({ title: "행사 품의서" });
    const plan = await useTemplate.propose(ctxOf(), { template: "품의서", values: [] });
    expect(plan.error).toBe("INVALID_INPUT");
    expect(plan.ask.options).toHaveLength(2);
    expect(plan.ask.options.map((option) => option.ref)).toContain(String(one._id));
  });

  test("보드가 여럿인데 말하지 않으면 어느 보드인지 묻는다", async () => {
    await addTemplate();
    await Board(HOME).create({ school: school._id, schoolId: school.schoolId, schoolName: school.schoolName, name: "학년 보드", slug: `b-${oid()}`, creator: teacher._id, boardMode: "alt" });
    const plan = await useTemplate.propose(ctxOf(), { template: "품의서", values: [] });
    expect(plan.ask.options.map((option) => option.label).sort()).toEqual(["학년 보드", "행정 보드"]);
  });

  test("쓸 수 없는 보드에는 카드를 만들지 않고, 카드 뒤 권한·템플릿이 바뀌면 저장하지 않는다", async () => {
    const template = await addTemplate();
    expect((await useTemplate.propose(ctxOf(colleague), { template: "품의서", values: [] })).summary).toContain("글을 쓸 수 있는 보드가 없습니다");
    const plan = await useTemplate.propose(ctxOf(), { template: "품의서", values: [] });
    await expect(useTemplate.commit(ctxOf(colleague), plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await world.Template.updateOne({ _id: template._id }, { $set: { revision: 2 } });
    await expect(useTemplate.commit(ctxOf(), plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
    await world.Template.updateOne({ _id: template._id }, { $set: { scope: "private", createdBy: String(colleague._id) } });
    await expect(useTemplate.commit(ctxOf(), plan.input, { pin: plan.pin })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await Post(HOME).countDocuments({})).toBe(0);
  });
});

describe("use_template: 활동", () => {
  test("화면의 템플릿 적용과 같이 비공개로 만들고 알림이 없으며, 문항 수까지 다시 읽는다", async () => {
    await addTemplate({ title: "도서 신청", kind: "boardActivity", payload: activityPayload() });
    const ctx = ctxOf(teacher, { userMessage: "도서 신청 템플릿으로 활동 만들어 줘" });
    const read = await find({ query: "도서 신청" }, ctx);
    expect(read.questions).toEqual(["1. [단답] 책 이름 · 필수", expect.stringContaining("까닭")]);
    const plan = await useTemplate.propose(ctx, { template: "도서 신청", title: "3월 도서 신청" });
    expectCardSaid(plan, "use_template");
    expect(plan.card.fields).toEqual(expect.arrayContaining([{ label: "공개", value: "비공개 초안" }, { label: "문항", value: "2" }]));
    const done = await useTemplate.commit(ctx, useTemplate.input.parse(plan.input), { pin: plan.pin });
    const [form] = await AltForm(HOME).find({}).lean();
    expect(form).toMatchObject({ title: "3월 도서 신청", isDraft: true });
    expect(form.fields).toHaveLength(importFromTransfer("boardActivity", activityPayload()).fields.length);
    expect(mockNotify).not.toHaveBeenCalled();
    expect(done.links[0].path).toContain(`form=${form._id}&mode=edit`);
    expect(await useTemplate.verify(ctx, plan.input, done)).toEqual({ ok: true });
    await AltForm(HOME).updateOne({ _id: form._id }, { $set: { isDraft: false } });
    expect(await useTemplate.verify(ctx, plan.input, done)).toMatchObject({ ok: false });
  });

  test("요일별 받기가 꺼지는 것을 카드에 밝히고, 칸 값을 주면 카드를 만들지 않는다", async () => {
    await addTemplate({ title: "도서 신청", kind: "boardActivity", payload: activityPayload({ weekdaySchedule: { enabled: true, days: [1] } }) });
    const plan = await useTemplate.propose(ctxOf(), { template: "도서 신청" });
    expect(plan.card.note).toContain("요일별 받기 설정은 꺼집니다");
    expect((await useTemplate.propose(ctxOf(), { template: "도서 신청", values: [{ slot: 1, value: "값" }] })).summary).toContain("edit_activity");
  });
});
