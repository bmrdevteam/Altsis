import { expectCardSaid } from "./helpers/cardSaid.js";
import { applyCardEdits } from "../../core/cardEdits.js";
import { saidOf } from "../../core/say.js";
import remindResponses from "../defs/remindResponses.tool.js";
import { BOARD_WORK_FAMILIES } from "../../routing/rules/intent.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };
const board = { _id: "b1", name: "2학년 과학" };
const quiz = { _id: "f1", title: "광합성 단원 확인 퀴즈", board: "b1" };
const survey = { _id: "f2", title: "현장체험 설문", board: "b1" };
const kids = [
  { _id: "s1", userId: "kim01", userName: "김하늘" },
  { _id: "s2", userId: "lee02", userName: "이바다" },
  { _id: "s3", userId: "park03", userName: "박구름" },
];

const ctx = ({ visible = [{ form: quiz, board }, { form: survey, board }], missing = kids, drafts = [], ...extra } = {}) => ({
  user,
  academyId: "acad",
  school: { _id: "sch" },
  pageContext: {},
  ...extra,
  deps: {
    gateTeacher: async () => ({ ok: true }),
    isSchoolNotificationOn: async () => true,
    readableFormPairs: async ({ includeDrafts }) => ({ visible: includeDrafts ? [...visible, ...drafts] : visible, hiddenClass: [] }),
    missingRespondents: async (_academy, form) => (typeof missing === "function" ? missing(form) : missing),
    ...(extra.deps || {}),
  },
});

describe("응답 요청 알림: 안 낸 사람에게만", () => {
  test("줄여 부른 이름으로 양식을 찾고, 미제출 명단과 알림 경로를 카드에 적는다", async () => {
    const plan = await remindResponses.propose(ctx(), { activity: "광합성 퀴즈" });
    expectCardSaid(plan, "remind_responses");
    expect(plan.summary).toBe(
      "「광합성 단원 확인 퀴즈」(2학년 과학)를 아직 내지 않은 3명에게 응답 요청 알림을 보냅니다: 김하늘, 이바다, 박구름. " +
        "알림 제목은 「광합성 단원 확인 퀴즈 - 응답 요청」입니다. 앱 알림으로 가고, 학원 설정에 따라 푸시·메일로도 갈 수 있습니다. 알림을 끈 사람에게는 가지 않습니다."
    );
    expect(plan.pin).toMatch(/^3:[0-9a-f]{12}$/);
  });

  test("일부만 고르면 명단 안에서만, 없는 이름은 막는다", async () => {
    const plan = await remindResponses.propose(ctx(), { activity: "광합성 퀴즈", people: ["이바다"] });
    expect(plan.summary).toMatch(/내지 않은 1명 \(안 낸 3명 중\)에게 응답 요청 알림을 보냅니다: 이바다\./);
    // 요약 글자는 그대로이고, 다른 언어 화면용 조각이 다 붙는다
    expect(saidOf(plan.summary).more).toBeUndefined();
    expect(saidOf(plan.summary).parts.map((part) => part.key)).toEqual(["say.summary.remindPart", "say.note.remindTitle", "say.note.remindChannels"]);
    expect(saidOf(plan.summary).parts[0].params).toMatchObject({ n: 1, total: 3, names: "이바다" });
    const miss = await remindResponses.propose(ctx(), { activity: "광합성 퀴즈", people: ["최해"] });
    expect(miss.error).toBe("INVALID_INPUT");
    expect(miss.summary).toMatch(/「최해」는 안 낸 사람 명단에 없습니다\. 안 낸 사람: 김하늘, 이바다, 박구름/);
  });

  test("모두 냈거나, 보드 이름만이라 여럿이거나, 비공개 초안이면 카드를 만들지 않는다", async () => {
    expect((await remindResponses.propose(ctx({ missing: [] }), { activity: "광합성 퀴즈" })).summary).toMatch(/모두 냈습니다/);
    const many = await remindResponses.propose(ctx(), { activity: "2학년 과학" });
    expect(many.summary).toMatch(/맞는 양식이 2개입니다: .*\[id f1\].*\[id f2\]/); // 같은 이름이 여럿이면 후보마다 id
    expect(many.ask.options.map((one) => one.ref)).toEqual(["f1", "f2"]); // 보기마다 양식 id(고른 뒤 그 id로 다시 부름)
    const draft = { _id: "f9", title: "식물 세포 퀴즈", board: "b1", isDraft: true };
    const hidden = await remindResponses.propose(ctx({ drafts: [{ form: draft, board }] }), { activity: "식물 세포 퀴즈" });
    expect(hidden.summary).toMatch(/비공개 초안이라 학생에게 보이지 않습니다/);
    expect((await remindResponses.propose(ctx(), {})).summary).toMatch(/어느 양식/);
  });

  test("학교에서 제출 요청 알림을 껐으면 카드를 만들지 않는다", async () => {
    const isSchoolNotificationOn = jest.fn(async () => false);
    const off = await remindResponses.propose(ctx({ deps: { isSchoolNotificationOn } }), { activity: "광합성 퀴즈" });
    expect(off.error).toBe("FORBIDDEN");
    expect(off.summary).toMatch(/학교에서 제출 요청 알림을 꺼 두어/);
    expect(isSchoolNotificationOn).toHaveBeenCalledWith("acad", "sch", "formReminder");

    const plan = await remindResponses.propose(ctx(), { activity: "광합성 퀴즈" });
    const late = ctx({ deps: { isSchoolNotificationOn } });
    await expect(remindResponses.commit(late, plan.input, { pin: plan.pin })).rejects.toThrow(/학교에서 제출 요청 알림을 꺼 두어/);
  });

  test("이름이 없으면 지금 연 활동", async () => {
    const plan = await remindResponses.propose(ctx({ pageContext: { formId: "f2" } }), {});
    expect(plan.summary).toMatch(/^「현장체험 설문」\(2학년 과학\)을 아직 내지 않은 3명/);
    expect(plan.input.activity).toBe("f2"); // 카드와 보내기가 같은 양식을 고르게 id를 싣는다
  });

  test("누르면 화면과 같은 sendReminder를 명단 아이디로 부르고, 그사이 명단이 바뀌면 멈춘다", async () => {
    const calls = [];
    const sheetRowControllers = {
      sendReminder: async (req, res) => {
        calls.push(req.body);
        return res.status(200).send({ sent: req.body.userIds.length });
      },
    };
    const base = ctx({ deps: { sheetRowControllers } });
    const plan = await remindResponses.propose(base, { activity: "광합성 퀴즈" });
    const done = await remindResponses.commit(base, plan.input, { pin: plan.pin });
    expect(calls).toEqual([{ form: "f1", userIds: ["kim01", "lee02", "park03"] }]);
    expect(done.summary).toBe("「광합성 단원 확인 퀴즈」(2학년 과학) 미제출 3명에게 응답 요청 알림을 보냈습니다. 알림을 끈 사람은 받지 않습니다.");
    expect(done.refresh).toBe("boards");

    const changed = ctx({ missing: kids.slice(0, 2), deps: { sheetRowControllers } });
    await expect(remindResponses.commit(changed, plan.input, { pin: plan.pin })).rejects.toThrow(/미제출 명단이 바뀌었습니다/);
    expect(calls).toHaveLength(1);
  });

  test("카드에 받는 사람과 보낼 글을 고칠 칸이 있고, 고친 값이 그대로 나간다", async () => {
    const people = kids.map((kid, i) => ({ ...kid, _id: String(i + 1).padStart(24, "a") }));
    const due = { ...quiz, settings: { closeAt: "2099-12-30T08:00:00.000Z" } };
    const calls = [];
    const sheetRowControllers = { sendReminder: async (req, res) => (calls.push(req.body), res.status(200).send({ sent: req.body.userIds.length })) };
    const base = ctx({ visible: [{ form: due, board }], missing: people, deps: { sheetRowControllers } });
    const plan = await remindResponses.propose(base, { activity: "광합성 퀴즈" });
    expect(plan.card.fields.map((field) => field.label)).toEqual(["활동", "보드", "마감"]);
    expect(plan.edits.people.options.map((one) => one.label)).toEqual(["김하늘", "이바다", "박구름"]);
    expect(plan.edits.message).toMatchObject({ value: "마감은 12월 30일 17:00입니다. 아직 내지 않았으면 제출해 주세요.", notice: { key: "form.reminder.due" } });

    const record = { payload: { input: plan.input, pin: plan.pin, edits: plan.edits } };
    const { record: edited } = applyCardEdits(record, { people: [people[1]._id], message: "내일까지 내 주세요" });
    await remindResponses.commit(base, edited.payload.input, { pin: edited.payload.pin });
    expect(calls).toEqual([{ form: "f1", userIds: ["lee02"], message: "내일까지 내 주세요" }]);

    // 고른 사람이 그사이 냈으면 보내지 않는다
    const later = ctx({ visible: [{ form: due, board }], missing: [people[0], people[2]], deps: { sheetRowControllers } });
    await expect(remindResponses.commit(later, edited.payload.input, {})).rejects.toThrow(/이미 낸 사람/);
    expect(calls).toHaveLength(1);
  });

  test("미제출·안 낸 말이 양식 갈래를 싣는다", () => {
    expect(BOARD_WORK_FAMILIES.form.test("미제출자 알려 줘")).toBe(true);
    expect(BOARD_WORK_FAMILIES.form.test("안 낸 학생한테 알림")).toBe(true);
  });
});

describe("같은 이름 양식 둘(실제 화면 사례)", () => {
  test("고른 보기의 id로 다시 부르면 그 양식으로 카드를 만든다", async () => {
    const plan = await remindResponses.propose(ctx(), { activity: "f1" });
    expect(plan.error).toBeUndefined();
    expect(plan.summary).toMatch(/광합성 단원 확인 퀴즈/);
  });
});
