/**
 * 응답 초안의 결재·회람 칸(#868 #829): 화면이 보낸 결재선·후보로 이름을 사람으로 바꾼다.
 */
jest.mock("../../src/services/aiProvider.js", () =>
  require("../helpers/fakeProvider.js").mockAiProviderModule()
);
jest.mock("../../src/services/aiUsage.js", () => ({ logAIUsage: jest.fn() }));

import {
  describePeopleForPrompt,
  findPerson,
  isPeopleField,
  peopleOnlyFields,
  resolvePeopleDraft,
  settlePeopleDrafts,
} from "../../src/services/formResponsePeople.js";
import { parseFormResponseDraftResponse } from "../../src/services/formResponseDraft.js";
import { executeFormResponseDraftSkill } from "../../src/services/aiSkills.js";
import { fakeProvider } from "../helpers/fakeProvider.js";
import { academy, approvalContext, approvalFields } from "../fixtures/approvalForm.js";

const MUSE = { user: "oid-m", userId: "adminMuse", userName: "관리자뮤즈" };
const KIM = { user: "oid-k", userId: "kim01", userName: "김부장" };
const KIM2 = { user: "oid-k2", userId: "kim02", userName: "김부장님반" };

const approvalPeople = (over = {}) => ({
  steps: [
    { no: 1, label: "부장" },
    { no: 2, label: "교감" },
  ],
  fixed: [{ label: "교육지원실장", name: "시험실장" }],
  circulation: { mode: "pick", current: [] },
  approvalCandidates: [MUSE, KIM],
  circulationCandidates: [MUSE, KIM],
  ...over,
});

const apprField = (people = approvalPeople()) => ({ fieldId: "f-appr", type: "approval", label: "결재자", people });
const circField = () => ({
  fieldId: "f-circ",
  type: "circulation",
  label: "회람",
  people: { circulation: { mode: "pick", current: [] }, circulationCandidates: [MUSE] },
});

describe("findPerson", () => {
  test("이름·아이디·호칭 붙은 이름으로 찾는다", () => {
    expect(findPerson([MUSE, KIM], "관리자뮤즈")).toEqual(MUSE);
    expect(findPerson([MUSE, KIM], "ADMINMUSE")).toEqual(MUSE);
    expect(findPerson([MUSE, KIM], "관리자뮤즈 선생님")).toEqual(MUSE);
    expect(findPerson([MUSE, KIM], { userName: "김부장" })).toEqual(KIM);
    expect(findPerson([MUSE, KIM], "뮤즈")).toEqual(MUSE);
  });
  test("후보가 아니거나 여럿이 맞으면 고르지 않는다", () => {
    expect(findPerson([MUSE, KIM], "홍길동")).toBeNull();
    expect(findPerson([KIM, KIM2], "김부")).toBeNull();
    expect(findPerson([], "관리자뮤즈")).toBeNull();
  });
});

describe("resolvePeopleDraft", () => {
  test("지정 단계 번호와 회람을 사람으로 바꾼다", () => {
    expect(resolvePeopleDraft(apprField(), { steps: { 1: "관리자뮤즈" }, circulation: ["관리자뮤즈"] })).toEqual({
      kind: "people",
      steps: [{ no: 1, label: "부장", approver: MUSE }],
      circulation: [MUSE],
    });
  });
  test("이름 하나는 1번 단계, 라벨 열쇠와 옛 배열 모양도 받는다", () => {
    expect(resolvePeopleDraft(apprField(), "관리자뮤즈").steps).toEqual([{ no: 1, label: "부장", approver: MUSE }]);
    expect(resolvePeopleDraft(apprField(), { 교감: "김부장" }).steps).toEqual([{ no: 2, label: "교감", approver: KIM }]);
    expect(
      resolvePeopleDraft(apprField(), { steps: [{ label: "교감", approver: { userId: "adminMuse" } }] }).steps
    ).toEqual([{ no: 2, label: "교감", approver: MUSE }]);
  });
  test("후보에 없는 이름은 unresolved로 남긴다", () => {
    expect(resolvePeopleDraft(apprField(), { steps: { 1: "홍길동" } })).toEqual({ kind: "people", unresolved: ["홍길동"] });
  });
  test("회람 칸은 회람 후보에서만 고른다", () => {
    expect(resolvePeopleDraft(circField(), ["관리자뮤즈", "김부장"])).toEqual({
      kind: "people",
      circulation: [MUSE],
      unresolved: ["김부장"],
    });
  });
  test("고를 자리가 없으면(고정만) 다루지 않는다", () => {
    const fixedOnly = apprField({ steps: [], fixed: [{ label: "교장", name: "시험교장" }] });
    expect(isPeopleField(fixedOnly)).toBe(false);
    expect(resolvePeopleDraft(fixedOnly, "관리자뮤즈")).toBeNull();
  });
});

describe("프롬프트와 답 문장", () => {
  test("지정 단계·고정 결재자·후보를 적는다", () => {
    const text = describePeopleForPrompt(apprField());
    expect(text).toContain("지정 단계: 1) 부장 (지금: 지정 안 함) · 2) 교감 (지금: 지정 안 함)");
    expect(text).toContain("고정(바꿀 수 없음): 교육지원실장: 시험실장");
    expect(text).toContain("결재 후보: 관리자뮤즈(adminMuse), 김부장(kim01)");
    expect(text).toContain("회람: 지정 가능 (지금: 없음)");
  });
  test("찾지 못한 사람과 지정하지 않은 칸을 알리고, 빈 칸은 반영하지 않는다", () => {
    const byField = { "f-appr": { kind: "people", unresolved: ["홍길동"] } };
    expect(settlePeopleDrafts([apprField(), circField()], byField)).toBe(
      " 후보에서 찾지 못한 사람: 「홍길동」. 지정하지 않은 결재·회람 칸: 「결재자」, 「회람」."
    );
    expect(byField).toEqual({});
  });
  test("FIELD 블록의 이름(JSON 아님)도 읽는다", () => {
    const { byField } = parseFormResponseDraftResponse(
      "<<<FIELD f-appr type=approval>>>\n관리자뮤즈\n<<<END_FIELD>>>",
      [apprField()]
    );
    expect(byField["f-appr"].steps[0].approver).toEqual(MUSE);
  });
});

describe("실행기", () => {
  beforeEach(() => fakeProvider.reset());
  const fields = () =>
    approvalFields().map((f) =>
      f.fieldId === "f-appr" ? apprField() : f.fieldId === "f-circ" ? circField() : f
    );
  const run = (message) =>
    executeFormResponseDraftSkill({
      academyId: "test",
      user: { _id: "u1", userId: "teacher01" },
      academy: academy(),
      season: null,
      school: null,
      context: approvalContext({ fields: fields() }),
      message,
    });

  test("요청한 결재자·회람을 지정하고, 빠진 결재·회람 칸은 다시 묻지 않는다", async () => {
    fakeProvider.reply(`<<<FIELD f-title type=text>>>
교재 구입 기안
<<<END_FIELD>>>
<<<FIELD f-appr type=approval>>>
{"steps":{"1":"관리자뮤즈"}}
<<<END_FIELD>>>`).reply("<<<FIELD f-doc type=docResponse>>>\n<<<SLOT (작성)>>>\n교재 구입 기안\n<<<END_SLOT>>>\n<<<END_FIELD>>>");
    const out = await run("제목은 교재 구입 기안, 금액 24,300원, 결재자는 관리자뮤즈로");
    expect(fakeProvider.calls).toHaveLength(2); // 기안문(f-doc)만 다시 묻는다
    expect(fakeProvider.userText(1)).toContain("누락 필드 id: f-doc");
    expect(fakeProvider.userText(1)).not.toContain("f-circ");
    expect(out.draft.byField["f-appr"]).toEqual({
      kind: "people",
      steps: [{ no: 1, label: "부장", approver: MUSE }],
    });
    expect(out.text).toContain("지정하지 않은 결재·회람 칸: 「회람」.");
    const prompt = fakeProvider.userText(0);
    expect(prompt).toContain("결재 후보: 관리자뮤즈(adminMuse)");
    expect(prompt).toContain('{"steps":{"1":"아이디"}');
  });

  test("#1313 결재·회람만 부탁하면 그 칸만 쓰고, 다른 칸을 지어내지 않는다", async () => {
    fakeProvider.reply(`<<<FIELD f-appr type=approval>>>
{"steps":{"1":"adminMuse"}}
<<<END_FIELD>>>
<<<FIELD f-circ type=circulation>>>
["관리er"]
<<<END_FIELD>>>`);
    const out = await run("결재자와 회람은 관리자뮤즈로 지정해 줘");
    expect(fakeProvider.calls).toHaveLength(1);
    const prompt = fakeProvider.userText(0);
    expect(prompt).not.toContain("f-title");
    expect(prompt).not.toContain("f-doc");
    expect(Object.keys(out.draft.byField).sort()).toEqual(["f-appr", "f-circ"]);
    expect(out.draft.byField["f-circ"].circulation).toEqual([MUSE]);
    expect(out.text).not.toContain("찾지 못한");
  });

  test("#1313 20라운드 결재 단계를 풀어 말해도 결재·회람만, 내용을 부탁하면 전체", () => {
    const people = approvalPeople({ steps: [{ no: 1, label: "부장" }, { no: 2, label: "교감·연구소장" }] });
    const list = [{ fieldId: "f-title", type: "input", label: "제목" }, apprField(people), circField(), { fieldId: "f-doc", type: "docResponse", label: "기안문" }];
    const ids = (out) => (out ? out.map((f) => f.fieldId).sort() : null);
    expect(ids(peopleOnlyFields(list, "결재자 칸은 부장과 교감·연구소장 두 단계 모두 관리자뮤즈로 지정하고, 회람도 관리자뮤즈로 지정해 줘."))).toEqual(["f-appr", "f-circ"]);
    expect(ids(peopleOnlyFields(list, "결재자와 회람은 관리자뮤즈로 지정해 줘."))).toEqual(["f-appr", "f-circ"]);
    expect(peopleOnlyFields(list, "결재자는 관리자뮤즈로 하고 지출결의 써 줘")).toBeNull();
    expect(peopleOnlyFields(list, "결재자는 관리자뮤즈로, 내일 현장체험학습 건으로 정리해 줘")).toBeNull();
    expect(peopleOnlyFields(list, "결재자는 관리자뮤즈로 하고 금액은 오만 원, 날짜는 내일로 해 줘")).toBeNull();
  });

  test("#1313 에이전트가 고쳐 쓴 요청이어도 사용자 말(userAsk)로 결재·회람 칸만 쓴다", async () => {
    const agentAsk = "결재자와 회람자를 관리자뮤즈로 지정하고 응답 초안을 작성해 주세요";
    expect(peopleOnlyFields(fields(), agentAsk)).toBeNull();
    fakeProvider.reply(`<<<FIELD f-appr type=approval>>>
{"steps":{"1":"adminMuse"}}
<<<END_FIELD>>>
<<<FIELD f-circ type=circulation>>>
["관리자뮤즈"]
<<<END_FIELD>>>`);
    const out = await executeFormResponseDraftSkill({
      academyId: "test",
      user: { _id: "u1", userId: "teacher01" },
      academy: academy(),
      season: null,
      school: null,
      context: approvalContext({ fields: fields(), userAsk: "결재자와 회람은 관리자뮤즈로 지정해 줘" }),
      message: agentAsk,
    });
    const prompt = fakeProvider.userText(0);
    expect(prompt).not.toContain("f-title");
    expect(prompt).not.toContain("f-doc");
    expect(Object.keys(out.draft.byField).sort()).toEqual(["f-appr", "f-circ"]);
  });

  const runWithTargets = (targetFieldIds, message) =>
    executeFormResponseDraftSkill({
      academyId: "test",
      user: { _id: "u1", userId: "teacher01" },
      academy: academy(),
      season: null,
      school: null,
      context: approvalContext({ fields: fields(), targetFieldIds, userAsk: message }),
      message,
    });

  test("#1313 18R 화면이 칸을 안 골라 쓸 수 있는 칸 전부를 보내도 결재·회람만 부탁하면 그 칸만 쓴다", async () => {
    fakeProvider.reply(`<<<FIELD f-appr type=approval>>>
{"steps":{"1":"adminMuse"}}
<<<END_FIELD>>>
<<<FIELD f-circ type=circulation>>>
["adminMuse"]
<<<END_FIELD>>>`);
    const all = fields().map((f) => f.fieldId);
    const out = await runWithTargets(all, "결재자와 회람은 관리자뮤즈로 지정해 줘.");
    const prompt = fakeProvider.userText(0);
    expect(prompt).not.toContain("f-title");
    expect(prompt).not.toContain("f-doc");
    expect(Object.keys(out.draft.byField).sort()).toEqual(["f-appr", "f-circ"]);
  });

  test("#1313 사용자가 실제로 칸을 골랐으면 그 칸을 그대로 쓴다", async () => {
    fakeProvider.reply(`<<<FIELD f-title type=text>>>
교재 구입 기안
<<<END_FIELD>>>
<<<FIELD f-appr type=approval>>>
{"steps":{"1":"adminMuse"}}
<<<END_FIELD>>>`);
    const out = await runWithTargets(["f-title", "f-appr"], "결재자는 관리자뮤즈로 지정해 줘");
    expect(fakeProvider.userText(0)).toContain("f-title");
    expect(out.draft.byField["f-title"]).toBeTruthy();
  });
});

describe("#1313 깨진 이름과 결재·회람만 부탁한 요청", () => {
  test("한글 이름에 영문·숫자가 섞여도 한 사람이면 찾는다", () => {
    expect(findPerson([MUSE, KIM], "관리er")).toEqual(MUSE);
    expect(findPerson([MUSE, KIM], "관리5자")).toEqual(MUSE);
    expect(findPerson([MUSE, KIM], "adminMuse")).toEqual(MUSE);
    expect(findPerson([KIM, KIM2], "김부x")).toBeNull();
    expect(findPerson([MUSE, KIM], "김x")).toBeNull();
  });

  test("결재·회람과 사람만 말한 요청일 때만 그 칸으로 좁힌다", () => {
    const fields = [
      { fieldId: "f-title", type: "text", label: "제목" },
      { fieldId: "f-doc", type: "docResponse", label: "기안문" },
      apprField(),
      circField(),
    ];
    const ids = (message) => peopleOnlyFields(fields, message)?.map((f) => f.fieldId) ?? null;
    expect(ids("결재자와 회람은 관리자뮤즈로 지정해 줘")).toEqual(["f-appr", "f-circ"]);
    expect(ids("결재는 '김부장'으로 해 주세요")).toEqual(["f-appr", "f-circ"]);
    expect(ids("제목은 교재 구입, 결재자는 관리자뮤즈로")).toBeNull();
    expect(ids("결재자는 관리자뮤즈로 하고 지출결의 내용도 알아서 써 줘")).toBeNull();
    expect(ids("결재 올려 줘")).toBeNull();
    expect(ids("결재자는 관리자뮤즈, 사유는 '교재 구입'")).toBeNull();
  });
});
