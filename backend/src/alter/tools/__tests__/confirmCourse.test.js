/**
 * 수업 승인·승인 취소(#1159 P0-4): 내가 담당 교사인 수업만, 내 칸만, 화면과 같은 컨트롤러(syllabuses.confirm·cancelConfirm)로.
 */
import { expectCardSaid } from "./helpers/cardSaid.js";
import { saidOf } from "../../core/say.js";
import tool from "../defs/confirmCourse.tool.js";

const me = { _id: "t1", academyId: "acad", userName: "김교사", auth: "member", schools: [{ school: "s1", schoolAuth: "member" }] };
const teacher = (id, name, confirmed) => ({ _id: id, userId: id, userName: name, confirmed });

const COURSES = () => [
  { _id: "c1", classTitle: "공통국어 A", user: "t9", count: 0, teachers: [teacher("t1", "김교사", false), teacher("t2", "이교사", false)] },
  { _id: "c2", classTitle: "과학 탐구", user: "t1", count: 0, teachers: [teacher("t1", "김교사", false)] },
  { _id: "c3", classTitle: "미술", user: "t1", count: 12, teachers: [teacher("t1", "김교사", true)] },
  { _id: "c4", classTitle: "음악", user: "t1", count: 0, teachers: [teacher("t1", "김교사", true)] },
];

/** 화면 컨트롤러 대역: 본인 칸만 바꾸고, 수강생이 있으면 취소를 거절한다(controllers/syllabuses.js와 같이). */
const fakeSyllabuses = (courses, calls) => {
  const flip = (value) => async (req, res) => {
    calls.push([value ? "confirm" : "cancel", req.user?._id, req.params._id]);
    const course = courses.find((row) => row._id === req.params._id);
    const line = course.teachers.find((one) => one._id === req.user._id);
    if (!line) return res.status(403).send({ message: "PERMISSION_DENIED" });
    if (!value && course.count > 0) return res.status(409).send({ message: "SYLLABUS_ENROLLED_ALREADY" });
    line.confirmed = value;
    return res.status(200).send({});
  };
  return { confirm: flip(true), cancelConfirm: flip(false) };
};

const ctx = ({ courses = COURSES(), calls = [] } = {}) => ({
  user: me,
  academyId: "acad",
  deps: {
    loadConfirmCourses: async () => ({ courses: courses.filter((row) => row.teachers.some((one) => one._id === me._id)) }),
    syllabusControllers: fakeSyllabuses(courses, calls),
  },
});

describe("confirm_course(#1159 P0-4)", () => {
  test("이름 없이 승인하면 내 승인이 남은 수업 모두, 카드에 남은 교사와 알림·확정을 적는다", async () => {
    const courses = COURSES();
    const calls = [];
    const c = ctx({ courses, calls });
    const card = await tool.propose(c, { action: "confirm" });
    expectCardSaid(card, "confirm_course");
    expect(card.title).toBe("수업 승인");
    expect(card.input).toEqual({ action: "confirm", courses: ["c1", "c2"] });
    expect(card.card.fields).toEqual([
      // 값의 글자는 그대로이고, 다른 언어 화면이 그릴 종류가 곁에 실린다(수업 이름은 사용자 자료라 그대로)
      { label: "공통국어 A", value: "내 승인 후 이교사 선생님 승인이 남음", i18n: { value: { key: "say.value.courseOthersLeft", params: { names: "이교사" } } } },
      { label: "과학 탐구", value: "내 승인으로 담당 교사 모두 승인 → 수업 확정", i18n: { value: { key: "say.value.courseLocks", params: {} } } },
    ]);
    expect(card.card.note).toContain("「수업 승인」 알림");
    expect(card.card.note).toContain("1개 수업은 담당 교사가 모두 승인해 확정");
    // 주석 글자는 그대로이고 조각마다 종류가 붙는다(다른 언어 화면용)
    expect(saidOf(card.card.note).parts.slice(0, 2)).toEqual([{ key: "say.note.confirmNotifies", params: {} }, { key: "say.note.confirmLocks", params: { n: 1 } }]);
    const done = await tool.commit(c, card.input, { pin: card.pin });
    expect(calls).toEqual([
      ["confirm", "t1", "c1"],
      ["confirm", "t1", "c2"],
    ]);
    expect(done.summary).toBe("「공통국어 A」, 「과학 탐구」 수업을 승인했습니다.");
    expect(saidOf(done.summary)).toEqual({ parts: [{ key: "say.done.courseConfirmed", params: { n: 2, names: "공통국어 A, 과학 탐구" } }] });
    expect(done.refresh).toBe("syllabus");
    expect(await tool.verify(c, card.input, done)).toEqual({ ok: true });
    // 다른 교사의 칸은 그대로다.
    expect(courses[0].teachers[1].confirmed).toBe(false);
  });

  test("모두 승인했으면 카드를 만들지 않는다", async () => {
    const courses = COURSES().map((row) => ({ ...row, teachers: row.teachers.map((one) => ({ ...one, confirmed: one._id === "t1" ? true : one.confirmed })) }));
    const out = await tool.propose(ctx({ courses }), { action: "confirm" });
    expect(out.read).toBe(true);
    expect(out.summary).toContain("모두 내가 이미 승인");
  });

  test("내가 담당 교사가 아닌 수업은 대신 승인할 수 없다고 말한다", async () => {
    const courses = [...COURSES(), { _id: "c9", classTitle: "체육", user: "t1", count: 0, teachers: [teacher("t5", "박교사", false)] }];
    const out = await tool.propose(ctx({ courses }), { action: "confirm", courses: ["체육"] });
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("담당 교사 본인만");
  });

  test("승인 취소는 수강생이 있는 수업을 카드 전에 거른다", async () => {
    const calls = [];
    const c = ctx({ calls });
    const refused = await tool.propose(c, { action: "cancel", courses: ["미술"] });
    expect(refused.error).toBe("INVALID_INPUT");
    expect(refused.summary).toContain("수강생 12명");
    const card = await tool.propose(c, { action: "cancel", courses: ["음악", "미술"] });
    expect(card.title).toBe("수업 승인 취소");
    expect(card.input.courses).toEqual(["c4"]);
    expect(card.summary).toContain("건너뜀: 미술(수강생 12명이 있어 승인 취소 불가)");
    const done = await tool.commit(c, card.input, { pin: card.pin });
    expect(calls).toEqual([["cancel", "t1", "c4"]]);
    // 한 일은 승인 취소다 — 영어 화면이 「Approve course: saved.」로 그리지 않게 종류가 붙는다(#2750)
    expect(done.summary).toBe("「음악」 수업을 승인을 취소했습니다.");
    expect(saidOf(done.summary)).toEqual({ parts: [{ key: "say.done.courseUnconfirmed", params: { n: 1, names: "음악" } }] });
  });

  test("카드 뒤에 수강생이 생기거나 상태가 바뀌면 저장하지 않는다", async () => {
    const courses = COURSES();
    const calls = [];
    const c = ctx({ courses, calls });
    const card = await tool.propose(c, { action: "cancel", courses: ["음악"] });
    courses[3].count = 1;
    await expect(tool.commit(c, card.input, { pin: card.pin })).rejects.toMatchObject({ code: "CHANGED_SINCE_CARD" });
    expect(calls).toEqual([]);
  });

  test("승인 취소는 수업 이름이 있어야 한다", async () => {
    const out = await tool.propose(ctx(), { action: "cancel" });
    expect(out.error).toBe("INVALID_INPUT");
    expect(out.summary).toContain("courses");
  });
});
