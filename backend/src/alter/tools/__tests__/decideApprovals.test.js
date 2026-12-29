import { expectCardSaid } from "./helpers/cardSaid.js";
import { saidOf } from "../../core/say.js";
import decideApprovals from "../defs/decideApprovals.tool.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };

const item = (n, extra = {}) => ({
  kind: "approve",
  boardId: "b1",
  boardTitle: "2학년 과학",
  formId: "f1",
  formTitle: "현장체험 신청서",
  rowId: `r${n}`,
  fieldId: "fa",
  fieldLabel: "담임 승인",
  stepLabel: "담임",
  respondentName: `홍길동0${n}`,
  respondentId: `hong0${n}`,
  ...extra,
});

const ok = (body) => async (req, res) => res.status(200).send(body(req));

const ctx = (items, extra = {}) => ({
  user,
  academyId: "acad",
  school: { _id: "s1" },
  seasonId: "season1",
  pageContext: {},
  ...extra,
  deps: {
    gateTeacher: async () => ({ ok: true }),
    loadSchoolTodos: async () => ({ items }),
    isBoardNotificationEnabled: async () => false,
    loadBoard: async () => ({ _id: "b1", school: "s1" }),
    ...(extra.deps || {}),
  },
});

describe("결재 처리: 내 차례 결재를 승인·반려", () => {
  test("사람 이름으로 고르고, 단계·알림을 카드에 적는다", async () => {
    const items = [item(1), item(2), item(3)];
    const plan = await decideApprovals.propose(ctx(items), { decision: "approve", people: ["홍길동01", "홍길동03"] });
    expectCardSaid(plan, "decide_approvals");
    expect(plan.summary).toBe(
      "결재 2건을 승인합니다: 「현장체험 신청서」 담임 단계 홍길동01, 홍길동03. 이 보드는 결재 알림이 꺼져 있어 알림은 가지 않습니다."
    );
    expect(plan.pin).toMatch(/^2:[0-9a-f]{12}$/);
    const loud = await decideApprovals.propose(ctx(items, { deps: { isBoardNotificationEnabled: async () => true } }), {
      decision: "approve",
      all: true,
    });
    expect(loud.summary).toMatch(/3건을 승인합니다: 「현장체험 신청서」 담임 단계 홍길동01, 홍길동02, 홍길동03\. 제출한 사람에게 결과 알림이 가고/);
  });

  test("한 건이면 낸 답을 카드 표로 보이고, 글로 못 보이는 칸은 수만 알린다. 읽지 못하면 요약 글만 보인다", async () => {
    const form = {
      fields: [
        { _id: "q1", label: "행선지", type: "text" },
        { _id: "q2", label: "가는 날", type: "multiSelect" },
        { _id: "q3", label: "보호자 서명", type: "signature" },
        { _id: "q4", label: "비고", type: "textarea" },
        { _id: "fa", label: "담임 승인", type: "approval" },
      ],
    };
    const data = { q1: "국립과학관", q2: ["화", "수"], q3: "data:image/png", q4: "", fa: { steps: [] } };
    const read = ctx([item(1)], { deps: { loadForm: async () => form, sheetRowControllers: { findById: ok(() => ({ row: { data } })) } } });
    const plan = await decideApprovals.propose(read, { decision: "approve", people: ["홍길동01"] });
    expectCardSaid(plan, "decide_approvals");
    expect(plan.card.fields.map(({ label, value }) => [label, value])).toEqual([
      ["활동", "현장체험 신청서"],
      ["제출한 사람", "홍길동01"],
      ["결재 단계", "담임"],
      ["행선지", "국립과학관"],
      ["가는 날", "화, 수"],
      ["그 밖", "1칸은 활동 화면에서 볼 수 있습니다"],
    ]);
    const denied = ctx([item(1)], { deps: { loadForm: async () => form, sheetRowControllers: { findById: async (req, res) => res.status(403).send({ message: "PERMISSION_DENIED" }) } } });
    const plain = await decideApprovals.propose(denied, { decision: "approve", people: ["홍길동01"] });
    expect(plain.card).toBeUndefined();
    expect(plain.summary).toMatch(/^결재 1건을 승인합니다/);
  });

  test("누구 것인지 없으면 묻게 하고, 반려는 사유가 있어야 하며, 없는 사람·활동은 남은 것을 알려 준다", async () => {
    const items = [item(1), item(2, { formId: "f2", formTitle: "방과후 신청" })];
    expect((await decideApprovals.propose(ctx(items), { decision: "approve" })).summary).toMatch(/사용자에게 물으세요/);
    expect((await decideApprovals.propose(ctx(items), { decision: "reject", all: true })).summary).toMatch(/반려 사유/);
    expect((await decideApprovals.propose(ctx(items), { decision: "approve", people: ["박구름"] })).summary).toMatch(
      /「박구름」은 내 차례 결재에 없습니다\. 결재를 기다리는 사람: 홍길동01, 홍길동02/
    );
    expect((await decideApprovals.propose(ctx(items), { decision: "approve", form: "수련회", all: true })).summary).toMatch(
      /결재가 남은 활동: 「현장체험 신청서」, 「방과후 신청」/
    );
    expect((await decideApprovals.propose(ctx([]), { decision: "approve", all: true })).summary).toMatch(/내 차례인 양식 결재가 없습니다/);
  });

  test("활동을 연 채 '다 승인'은 그 활동 것만 고른다", async () => {
    const items = [item(1), item(2, { formId: "f2", formTitle: "방과후 신청", rowId: "r9" })];
    const plan = await decideApprovals.propose(ctx(items, { pageContext: { formId: "f2" } }), { decision: "approve", all: true });
    expect(plan.summary).toMatch(/^결재 1건을 승인합니다: 「방과후 신청」 담임 단계 홍길동02\./);
    // 요약 글자는 그대로이고, 다른 언어 화면용 조각(틀 문장 + 알림 사실)이 다 붙는다(목록 값은 낱말 없이)
    expect(saidOf(plan.summary).more).toBeUndefined();
    expect(saidOf(plan.summary).parts[0]).toEqual({ key: "say.summary.approvalsApprove", params: { n: 1, list: "“방과후 신청” (담임) 홍길동02" } });
    expect(saidOf(plan.summary).parts[1].key).toMatch(/^say\.note\.approvalNotify/);
  });

  test("누르면 활동별로 화면의 일괄 결재를 부르고, 그사이 목록이 바뀌면 멈춘다", async () => {
    const items = [item(1), item(2), item(3, { formId: "f2", formTitle: "방과후 신청" })];
    const calls = [];
    const sheetRowControllers = {
      bulkApprove: ok((req) => {
        calls.push(req.body);
        const [first, ...rest] = req.body.items;
        return {
          succeeded: [first].map((one) => ({ rowId: one.rowId })),
          failed: rest.map((one) => ({ rowId: one.rowId, message: "다른 사용자가 먼저 처리했습니다." })),
        };
      }),
    };
    const run = ctx(items, { deps: { sheetRowControllers } });
    const plan = await decideApprovals.propose(run, { decision: "reject", all: true, reason: "날짜를 다시 확인해 주세요" });
    expect(plan.summary).toMatch(/\. 반려 사유: 날짜를 다시 확인해 주세요\./);
    const done = await decideApprovals.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([
      { form: "f1", status: "rejected", reason: "날짜를 다시 확인해 주세요", items: [{ rowId: "r1", fieldId: "fa" }, { rowId: "r2", fieldId: "fa" }] },
      { form: "f2", status: "rejected", reason: "날짜를 다시 확인해 주세요", items: [{ rowId: "r3", fieldId: "fa" }] },
    ]);
    expect(done.summary).toBe("결재 2건을 반려했습니다. 처리하지 못한 건: 홍길동02(다른 사용자가 먼저 처리했습니다.).");
    expect(saidOf(done.summary)).toEqual({ parts: [{ key: "say.done.approvalsRejected", params: { n: 2 } }], more: true }); // 한 일은 반려, 못 한 건이 글에 더 있다
    expect(done.links[0].path).toBe("/boards/b1?sheet=f1#활동"); // 응답 화면(#2750)
    expect(saidOf(done.links[0].title)?.key).toBe("say.link.openResponses");

    const moved = ctx([item(1), item(2)], { deps: { sheetRowControllers } });
    await expect(decideApprovals.commit(moved, plan.input, { pin: plan.pin })).rejects.toThrow(/결재 목록이 바뀌었습니다/);
  });

  test("저장 뒤 다시 읽기(#879): 처리한 결재가 목록에서 빠졌는지 본다", async () => {
    const items = [item(1), item(2)];
    const sheetRowControllers = { bulkApprove: ok((req) => ({ succeeded: req.body.items.map((one) => ({ rowId: one.rowId })) })) };
    const run = ctx(items, { deps: { sheetRowControllers } });
    const plan = await decideApprovals.propose(run, { decision: "approve", all: true });
    const done = await decideApprovals.commit(run, plan.input, { pin: plan.pin });
    expect(done.expect).toEqual({ keys: ["r1:fa", "r2:fa"] });
    expect(await decideApprovals.verify(ctx([]), plan.input, done)).toEqual({ ok: true });
    expect(await decideApprovals.verify(ctx([item(2)]), plan.input, done)).toEqual({ ok: false, note: "처리한 결재 1건이 아직 목록에 있습니다." });
    expect(await decideApprovals.verify(ctx([]), plan.input, { expect: { keys: [] } })).toBeNull();
  });
});

describe("보드 일 갈래", () => {
  test("결재 말은 결재 도구만, 보드 화면은 모든 갈래를 싣는다", async () => {
    const { boardWorkDeps } = await import("../../routing/rules/intent.js");
    const { createAgentTools } = await import("../registry.js");
    const names = (args) => createAgentTools(boardWorkDeps(args)).map((tool) => tool.name);
    const approval = names({ message: "내 결재 대기 다 승인해 줘" });
    expect(approval).toEqual(expect.arrayContaining(["decide_approvals", "read_form_responses"]));
    expect(approval).not.toEqual(expect.arrayContaining(["create_activity"]));
    expect(approval).not.toContain("manage_board");
    expect(names({ message: "2학년 과학 보드에 퀴즈 만들어 줘" })).toEqual(
      expect.arrayContaining(["create_activity", "edit_activity", "manage_board"])
    );
    expect(names({ message: "2학년 과학 보드에 퀴즈 만들어 줘" })).not.toContain("decide_approvals");
    expect(names({ message: "이거 처리해 줘", pageContext: { pageType: "sheet" } })).toEqual(
      expect.arrayContaining(["decide_approvals", "manage_board", "create_activity"])
    );
    expect(names({ message: "내일 일정 알려 줘" })).not.toEqual(expect.arrayContaining(["decide_approvals"]));
    expect(names({ message: "내일 일정 알려 줘" })).not.toContain("manage_board");
  });
});

describe("한 사람의 응답이 여럿일 때(#2753)", () => {
  const a = item(1, { rowId: "a".repeat(18) + "000007", respondentName: "엄다은", respondentId: "um" });
  const b = item(2, { rowId: "a".repeat(18) + "000008", respondentName: "엄다은", respondentId: "um" });
  test("응답 번호로 그 응답 하나만 고른다", async () => {
    const plan = await decideApprovals.propose(ctx([a, b]), { decision: "approve", people: ["r000007"] });
    expect(plan.summary).toContain("결재 1건을 승인합니다");
  });
  test("이름으로 둘 다 고르면 카드에 응답 번호를 붙여 구분한다", async () => {
    const plan = await decideApprovals.propose(ctx([a, b]), { decision: "approve", people: ["엄다은"] });
    expect(plan.summary).toContain("엄다은(r000007), 엄다은(r000008)");
  });
  test("없는 번호면 저장하지 않는다", async () => {
    const plan = await decideApprovals.propose(ctx([a, b]), { decision: "approve", people: ["r999999"] });
    expect(plan.error).toBe("INVALID_INPUT");
  });
});
