import copyActivity from "../defs/copyActivity.tool.js";

const user = { _id: "u1", academyId: "acad", userId: "t1", userName: "김선생" };
const board = { _id: "b".repeat(24), name: "2학년 과학" };
const FORM_ID = "f".repeat(24);
const form = (extra = {}) => ({ _id: FORM_ID, title: "광합성 단원 확인 퀴즈", board: board._id, isDraft: true, updatedAt: new Date("2026-12-12T01:00:00Z"), ...extra });
const row = (value = form()) => ({ form: value, board, pick: `${board.name}/${value.title}`, state: value.isDraft ? "비공개" : "공개" });

const ctx = (extra = {}) => ({
  user,
  academyId: "acad",
  school: { _id: "s1" },
  pageContext: {},
  ...extra,
  deps: { findEditableActivities: async () => [row()], ...(extra.deps || {}) },
});

describe("활동 복제(2026-12-12 네 기둥 평가: form.duplicate 닿지 않음)", () => {
  test("카드는 복사본 이름과 공개 여부를 말한다. 공개 원본이면 바로 보인다고 먼저 알린다", async () => {
    const plan = await copyActivity.propose(ctx(), { activity: "광합성" });
    expect(plan.summary).toBe(
      "「2학년 과학」 보드의 「광합성 단원 확인 퀴즈」를 「광합성 단원 확인 퀴즈 (복사)」로 복제합니다. 문항·채점 방식·설정은 그대로이고 응답은 옮기지 않습니다. 복사본은 비공개로 만들어집니다."
    );
    expect(plan.input).toEqual({ activity: FORM_ID });
    const open = await copyActivity.propose(ctx({ deps: { findEditableActivities: async () => [row(form({ isDraft: false }))] } }), { activity: "광합성" });
    expect(open.summary).toMatch(/원본이 공개라 복사본도 바로 공개되어 구성원에게 보입니다/);
    expect((await copyActivity.propose(ctx(), {})).error).toBe("INVALID_INPUT");
  });

  test("누르면 화면 복제 API를 같은 사용자로 부르고, 카드 뒤 활동이 바뀌면 멈춘다", async () => {
    const calls = [];
    const duplicateForm = async (req, res) => {
      calls.push(req.params);
      res.status(200).send({ form: { _id: "c".repeat(24), title: "광합성 단원 확인 퀴즈 (복사)", board: board._id, isDraft: true } });
    };
    const plan = await copyActivity.propose(ctx(), { activity: "광합성" });
    const done = await copyActivity.commit(ctx({ deps: { duplicateForm } }), plan.input, { pin: plan.pin });
    expect(calls).toEqual([{ _id: FORM_ID }]);
    expect(done.summary).toBe("「광합성 단원 확인 퀴즈 (복사)」를 만들었습니다(비공개).");
    expect(done.links[0].path).toContain(`form=${"c".repeat(24)}`);
    await expect(copyActivity.commit(ctx({ deps: { duplicateForm } }), plan.input, { pin: "f:1" })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
  });
});
