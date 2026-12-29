/**
 * 학교 링크·목표 표시(#1159 P1 9): 학교 관리 「링크」·「목표」 탭과 같은 컨트롤러로 저장하고, 카드에 바뀌는 것을 적는다.
 */
import { saidOf } from "../../core/say.js";
import { expectCardSaid } from "./helpers/cardSaid.js";
import { mergeGoalDisplay } from "../../../constants/defaultGoalDisplay.js";
import goalTool from "../defs/manageGoalDisplay.tool.js";
import linksTool from "../defs/manageSchoolLinks.tool.js";

const manager = { _id: "u1", academyId: "acad", auth: "member", schools: [{ school: "s1", schoolAuth: "manager" }] };
const member = { ...manager, schools: [{ school: "s1", schoolAuth: "member" }] };

const CATALOG = {
  formArchive: [{ label: "출결", authStudent: "view", dataType: "array" }],
  evaluationLabels: ["세특"],
  boardForms: [{ formId: "f1", title: "노트북 대여" }],
};

const setup = (school, user = manager) => {
  const calls = [];
  const ctx = {
    user,
    academyId: "acad",
    school: { _id: "s1" },
    deps: {
      loadSchool: async () => JSON.parse(JSON.stringify(school)),
      loadGoalCatalog: async () => CATALOG,
      schoolControllers: {
        updateLinks: async (req, res) => {
          calls.push(["links", req.params._id, req.body.links]);
          school.links = req.body.links;
          return res.status(200).send({ links: school.links });
        },
        updateGoalDisplay: async (req, res) => {
          calls.push(["goal", req.params._id, req.body.goalDisplay]);
          school.goalDisplay = req.body.goalDisplay;
          return res.status(200).send({ goalDisplay: school.goalDisplay });
        },
      },
    },
  };
  return { ctx, calls };
};

const run = async (tool, ctx, data) => {
  const card = await tool.propose(ctx, data);
  if (card.error || card.read) return { card };
  const done = await tool.commit(ctx, card.input, { pin: card.pin });
  const verified = await tool.verify(ctx, card.input, done);
  return { card, done, verified };
};

describe("manage_school_links", () => {
  const school = () => ({ _id: "s1", schoolName: "햇살중", links: [{ title: "학교 홈페이지", url: "https://a.example.kr/" }, { title: "급식", url: "https://b.example.kr/" }] });

  test("주소 앞에 https://를 붙여 더하고, 바뀐 뒤 목록을 카드에 적고, 화면과 같은 컨트롤러로 목록 전체를 저장한다", async () => {
    const data = school();
    const { ctx, calls } = setup(data);
    const { card, done, verified } = await run(linksTool, ctx, { action: "add", title: "도서관", url: "lib.example.kr", position: 1 });
    expect(card.summary).toBe("「도서관」(https://lib.example.kr/) 링크를 1번째에 더합니다.");
    expect(card.card.fields.find((f) => f.label === "바뀐 뒤").value.split("\n")[0]).toBe("1. 도서관 (https://lib.example.kr/)");
    // 「바뀜」 값의 글자는 그대로이고, 다른 언어 화면이 그릴 종류가 곁에 실린다(영어 화면에 한국어 문장이 남지 않게). 한 일의 종류도 붙는다.
    expect(card.card.fields.find((f) => f.label === "바뀜")).toEqual({ label: "바뀜", value: card.summary, i18n: { value: { key: "say.summary.linkAdd", params: { title: "도서관", url: "https://lib.example.kr/", at: 1 } } } });
    expect(saidOf(done.summary).parts[0]).toEqual({ key: "say.done.linkAdded", params: { title: "도서관", url: "https://lib.example.kr/", at: 1 } });
    expect(calls).toEqual([["links", "s1", [{ url: "https://lib.example.kr/", title: "도서관" }, ...school().links]]]);
    expect(done.summary.startsWith("「도서관」(https://lib.example.kr/) 링크를 1번째에 더했습니다. 학교 링크 3개:")).toBe(true);
    expect(verified).toEqual({ ok: true });
  });

  test("순서 번호·이름으로 찾아 옮기고 지운다. 없는 링크·웹 주소 아닌 값은 카드를 만들지 않는다", async () => {
    const { ctx, calls } = setup(school());
    await run(linksTool, ctx, { action: "move", link: "2번", position: 1 });
    expect(calls[0][2].map((row) => row.title)).toEqual(["급식", "학교 홈페이지"]);
    await run(linksTool, ctx, { action: "remove", link: "학교 홈페이지" });
    expect(calls[1][2].map((row) => row.title)).toEqual(["급식"]);
    const last = await linksTool.propose(ctx, { action: "remove", link: "급식" });
    expect(last.card.fields.map((f) => f.i18n?.value?.key)).toEqual([undefined, "say.summary.linkRemove", "say.value.noLinks"]); // 「링크 없음」도 종류가 붙는다
    expect((await linksTool.propose(ctx, { action: "remove", link: "도서관" })).summary).toContain("「도서관」 링크가 없습니다. 학교 링크 1개: 1. 급식");
    expect((await linksTool.propose(ctx, { action: "add", title: "메모", url: "그냥 글자" })).error).toBe("INVALID_INPUT");
  });

  test("관리자가 아니면 읽지도 바꾸지도 않고, 카드 뒤 목록이 바뀌었으면 저장하지 않는다", async () => {
    expect((await linksTool.propose(setup(school(), member).ctx, { action: "list" })).summary).toBe("학교 링크는 그 학교 관리자만 바꿀 수 있습니다.");
    const data = school();
    const { ctx, calls } = setup(data);
    const card = await linksTool.propose(ctx, { action: "update", link: "급식", title: "오늘 급식" });
    expectCardSaid(card, "manage_school_links");
    data.links.push({ title: "새로", url: "https://c.example.kr/" });
    await expect(linksTool.commit(ctx, card.input, { pin: card.pin })).rejects.toMatchObject({ status: 409 });
    expect(calls).toEqual([]);
  });
});

describe("manage_goal_display", () => {
  test("학생 「기록」 섹션 숨기기: 화면과 같이 항목마다 꺼짐을 적고, 교사는 그대로", async () => {
    const data = { _id: "s1", schoolName: "햇살중", goalDisplay: mergeGoalDisplay({}) };
    const { ctx, calls } = setup(data);
    const { card, done, verified } = await run(goalTool, ctx, { action: "change", audience: "student", section: "기록", show: false });
    expect(card.summary).toBe("목표 표시: 학생 · 기록: 보임 → 숨김.");
    const saved = calls[0][2];
    expect(saved.student.archive).toBe(false);
    expect(saved.student.items["archive:출결"]).toEqual({ enabled: false, target: null });
    expect(saved.teacher).toEqual(mergeGoalDisplay({}).teacher);
    expect(done.summary).toBe("목표 표시를 바꿨습니다: 학생 · 기록: 보임 → 숨김.");
    expect(verified).toEqual({ ok: true });
  });

  test("항목 목표 숫자는 숫자 항목만, 둘 다(both)면 그 섹션이 있는 역할에 적용한다", async () => {
    const data = { _id: "s1", schoolName: "햇살중", goalDisplay: mergeGoalDisplay({}) };
    const { ctx, calls } = setup(data);
    const { card } = await run(goalTool, ctx, { action: "change", section: "개설 수업", items: ["총 학점"], target: 20 });
    expect(card.summary).toBe("목표 표시: 교사 · 개설 수업 > 총 학점: 목표 없음 → 목표 20.");
    expectCardSaid(card, "manage_goal_display");
    expect(calls[0][2].teacher.items["created:총 학점"]).toEqual({ enabled: true, target: 20 });
    const refused = await goalTool.propose(ctx, { action: "change", items: ["노트북 대여"], target: 5 });
    expect(refused.summary).toContain("목표 숫자를 받지 않습니다");
    const missing = await goalTool.propose(ctx, { action: "change", items: ["봉사"], show: true });
    expect(missing.summary).toContain("「봉사」 항목이 없습니다");
  });

  test("이미 그 설정이면 카드를 만들지 않고, list는 섹션·항목·목표 숫자를 읽는다", async () => {
    const data = { _id: "s1", schoolName: "햇살중", goalDisplay: mergeGoalDisplay({ teacher: { items: { "created:총 학점": { enabled: true, target: 20 } } } }) };
    const { ctx } = setup(data);
    expect((await goalTool.propose(ctx, { action: "change", audience: "student", section: "보드", show: true })).read).toBe(true);
    const list = await goalTool.propose(ctx, { action: "list", audience: "teacher" });
    expect(list.summary).toContain("개설 수업 보임: 개설 수업, 총 학점(목표 20), 총 수강생");
    expect(list.summary.startsWith("교사 — 수강 현황 보임:")).toBe(true);
    // #2655: 목표 숫자를 받는 항목과 Alter가 카드로 바꾼다는 것을 함께 준다.
    expect(list.summary).toMatch(/목표 숫자를 받는 항목: .*총 학점/);
    expect(list.summary).not.toMatch(/목표 숫자를 받는 항목: [^\n]*노트북 대여/);
    expect(list.summary).toContain("change로 확인 카드를 만들어 Alter가 저장합니다");
  });
});
