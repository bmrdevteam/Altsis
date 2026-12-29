import manageCourse from "../defs/manageCourse.tool.js";

const T1 = "t1";
const course = (id, title, extra = {}) => ({
  _id: `c${id}`.padEnd(24, "0"),
  classTitle: title,
  user: "t9",
  teachers: [{ _id: T1, userName: "멘토", confirmed: true }],
  count: 2,
  limit: 3,
  season: "season1",
  ...extra,
});
const science = course("1", "과학 탐구");
const draft = course("2", "미술 감상", { teachers: [{ _id: T1, confirmed: false }] });
const full = {
  ...science,
  time: [{ label: "월1", day: "월", start: "09:00", end: "09:45" }],
  point: 2,
  classroom: "과학실",
  subject: ["과학"],
  info: { goal: "관찰" },
};
const students = [
  { _id: "r1", user: "u1", userId: "s1", userName: "김하늘", grade: "1" },
  { _id: "r2", user: "u2", userId: "s2", userName: "이바다", grade: "1" },
  { _id: "r3", user: "u3", userId: "s3", userName: "박산", grade: "2" },
  { _id: "r4", user: "u4", userId: "s4", userName: "김하늘별", grade: "2" },
];

const ctx = (extra = {}, target = {}) => ({
  academyId: "eval",
  user: { _id: T1, academyId: "eval" },
  school: { _id: "school1" },
  seasonId: "season1",
  ...extra,
  deps: {
    loadCourseTarget: async () => ({ manager: false, canEditSyllabus: true, canInvite: true, courses: [science, draft], ...target }),
    loadSyllabus: async (id) => (String(id) === science._id ? full : String(id) === draft._id ? draft : null),
    loadRoster: async () => ({ students, enrolledIds: ["u3"] }),
    loadSeasonRooms: async () => [],
    loadTimeContext: async () => ({ formData: [], courses: [science, draft], fields: [] }),
    ...(extra.deps || {}),
  },
});

describe("manage_course: 한 수업에 학생 초대·정원·강의실 (#781 #782)", () => {
  test("초대 카드는 학생 이름·인원·정원과 초대 알림을 적고, 학기 권한은 그대로라고 말한다", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "과학", action: "invite", students: ["이바다", "박산"] });
    expect(plan.summary).toMatch(/^「과학 탐구」에 이바다 학생을 수강생으로 초대합니다\(지금 2명 → 3명, 정원 3명\)\. 이미 수강 중: 박산\./);
    expect(plan.summary).toMatch(/수업 초대 알림이 가고/);
    expect(plan.summary).toMatch(/학기 수강신청 권한은 그대로/);
    expect(plan.input).toEqual({ course: science._id, action: "invite", students: ["r2"] });
  });

  test("정원 초과·동명이인·없는 학생·승인 전 수업·교사 수강신청 권한 닫힘은 카드 대신 까닭", async () => {
    const over = await manageCourse.propose(ctx(), { course: "과학 탐구", action: "invite", students: ["이바다", "김하늘별"] });
    expect(over.summary).toMatch(/정원 3명이라 2명을 더 넣으면 정원을 넘습니다/);
    const two = await manageCourse.propose(ctx(), { course: "과학 탐구", action: "invite", students: ["김하늘"] });
    expect(two.input).toEqual({ course: science._id, action: "invite", students: ["r1"] });
    const many = await manageCourse.propose(ctx(), { course: "과학 탐구", action: "invite", students: ["하늘"] });
    expect(many.summary).toMatch(/「하늘」에 맞는 학생이 2명입니다: 김하늘\(1\), 김하늘별\(2\)\. 누구인지 사용자에게 물으세요/);
    const none = await manageCourse.propose(ctx(), { course: "과학 탐구", action: "invite", students: ["최구름"] });
    expect(none.summary).toMatch(/「최구름」은 이번 학기 학생 명단에 없습니다/);
    const notYet = await manageCourse.propose(ctx(), { course: "미술", action: "invite", students: ["이바다"] });
    expect(notYet.summary).toMatch(/아직 승인되지 않은 수업/);
    // 승인 전 수업이어도 없는 학생이면 그 말이 먼저다(#1476).
    const ghost = await manageCourse.propose(ctx(), { course: "미술", action: "invite", students: ["없는학생99"] });
    expect(ghost.summary).toMatch(/「없는학생99」는 이번 학기 학생 명단에 없습니다/);
    const closed = await manageCourse.propose(ctx({}, { canInvite: false }), { course: "과학 탐구", action: "invite", students: ["이바다"] });
    expect(closed.summary).toMatch(/교사의 이번 학기 수강신청 권한/);
    expect(closed.summary).toMatch(/학생 수강신청 권한을 열면 모든 학생이/);
  });

  test("누르면 학생마다 수업 화면 「초대」와 같은 API를 부르고, 실패한 학생은 서버 까닭과 함께 알린다", async () => {
    const calls = [];
    const enrollmentControllers = {
      enroll: async (req, res) => {
        calls.push({ body: req.body, user: req.user._id });
        if (req.body.registration === "r1") {
          const err = new Error("이미 듣는 수업과 시간이 겹칩니다.");
          err.status = 409;
          return res.status(409).send({ message: err.message });
        }
        return res.status(200).send({ enrollment: {} });
      },
    };
    const run = ctx({ deps: { enrollmentControllers } });
    const done = await manageCourse.commit(run, { course: science._id, action: "invite", students: ["r1", "r2"] });
    expect(calls).toEqual([
      { body: { syllabus: science._id, registration: "r1" }, user: T1 },
      { body: { syllabus: science._id, registration: "r2" }, user: T1 },
    ]);
    expect(done.summary).toMatch(/^「과학 탐구」에 이바다 학생을 수강생으로 초대했습니다\. 넣지 못한 학생: 김하늘\(/);
    expect(done.links[0].path).toBe(`/courses/mentoring/${science._id}`);
  });

  test("교과목 바꾸기는 학기 교과목 목록의 한 줄로, 수업 이름은 그대로(#2150)", async () => {
    const calls = [];
    const syllabusControllers = {
      updateV2: async (req, res) => {
        calls.push({ id: req.params._id, body: req.body });
        res.status(200).send({ syllabus: {} });
      },
    };
    const subjects = { subjects: { data: [["과학"], ["과학교과", "물리"], ["국어"]] } };
    const run = ctx({ deps: { syllabusControllers, loadSeasonSubjects: async () => subjects } });
    const plan = await manageCourse.propose(run, { course: "과학 탐구", action: "subject", subject: "물리" });
    expect(plan.summary).toBe("「과학 탐구」의 교과목을 과학 → 과학교과 / 물리로 바꿉니다. 수업 이름은 그대로입니다.");
    expect(plan.input).toEqual({ course: science._id, action: "subject", subject: "과학교과 / 물리" });
    await manageCourse.commit(run, plan.input, { pin: plan.pin });
    expect(calls[0].body).toMatchObject({ classTitle: "과학 탐구", subject: ["과학교과", "물리"], limit: 3 });
    const none = await manageCourse.propose(run, { course: "과학 탐구", action: "subject", subject: "체육" });
    expect(none.error || none.summary).not.toMatch(/바꿉니다/);
    const same = await manageCourse.propose(run, { course: "과학 탐구", action: "subject", subject: "과학" });
    expect(same.summary || same.error).toMatch(/이미/);
  });

  test("정원 바꾸기는 다른 칸을 지금 값 그대로 두고 limit만 바꿔 수업 수정 API로 저장한다", async () => {
    const calls = [];
    const syllabusControllers = {
      updateV2: async (req, res) => {
        calls.push({ id: req.params._id, body: req.body });
        res.status(200).send({ syllabus: {} });
      },
    };
    const run = ctx({ deps: { syllabusControllers } });
    const plan = await manageCourse.propose(run, { course: "과학 탐구", action: "limit", limit: 25 });
    expect(plan.summary).toBe("「과학 탐구」의 수강정원을 3명 → 25명으로 바꿉니다(지금 수강생 2명). 이 카드는 수강정원만 바꿉니다.");
    // 표의 맨 윗줄은 어느 수업인지다(사용자 결정 12/24: 정원 카드에 수업 이름이 없었다)
    expect(plan.card.fields.map((field) => [field.label, field.value, field.before])).toEqual([["수업", "과학 탐구", undefined], ["수강정원", "25명", "3명"]]);
    const done = await manageCourse.commit(run, plan.input, { pin: plan.pin });
    expect(calls).toEqual([
      {
        id: science._id,
        body: { classTitle: "과학 탐구", time: full.time, point: 2, classroom: "과학실", subject: ["과학"], teachers: science.teachers, info: full.info, limit: 25 },
      },
    ]);
    expect(done.summary).toBe("「과학 탐구」의 수강정원을 25명으로 바꿨습니다.");
    const small = await manageCourse.propose(run, { course: "과학 탐구", action: "limit", limit: 1 });
    expect(small.summary).toMatch(/수강생이 2명이라 정원을 1명으로 줄일 수 없습니다/);
    const free = await manageCourse.propose(run, { course: "과학 탐구", action: "limit", limit: 0 });
    expect(free.summary).toMatch(/3명 → 제한 없음으로/);
  });

  test("저장 뒤 다시 읽기(#879): 수강생 명단·정원·강의실을 다시 읽어 본다", async () => {
    const enrollmentControllers = { enroll: async (req, res) => res.status(200).send({ enrollment: {} }) };
    const run = ctx({ deps: { enrollmentControllers } });
    const invited = await manageCourse.commit(run, { course: science._id, action: "invite", students: ["r1", "r2"] });
    expect(invited.expect).toEqual({ syllabus: science._id, users: ["u1", "u2"] });
    expect(await manageCourse.verify(run, { action: "invite" }, invited)).toEqual({ ok: false, note: "초대한 학생 2명이 수강생 명단에 없습니다." });
    const enrolled = ctx({ deps: { loadRoster: async () => ({ students, enrolledIds: ["u1", "u2", "u3"] }) } });
    expect(await manageCourse.verify(enrolled, { action: "invite" }, invited)).toEqual({ ok: true });
    const done = { expect: { syllabus: science._id } };
    expect(await manageCourse.verify(run, { action: "limit", limit: 25 }, done)).toEqual({ ok: false, note: "수업의 수강정원이 요청과 다릅니다." });
    expect(await manageCourse.verify(run, { action: "limit", limit: 3 }, done)).toEqual({ ok: true });
    expect(await manageCourse.verify(run, { action: "classroom", classroom: "과학실" }, done)).toEqual({ ok: true });
    expect(await manageCourse.verify(run, { action: "limit" }, { expect: { syllabus: "x" } })).toEqual({ ok: false, note: "수업을 다시 찾지 못했습니다." });
  });

  test("카드 뒤에 정원이나 수강생이 바뀌면 저장하지 않는다", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "과학 탐구", action: "limit", limit: 25 });
    const later = ctx({ deps: { loadSyllabus: async () => ({ ...full, count: 3 }) } });
    await expect(manageCourse.commit(later, plan.input, { pin: plan.pin })).rejects.toMatchObject({ status: 409 });
  });

  test("강의실 바꾸기와 빈 입력", async () => {
    const plan = await manageCourse.propose(ctx(), { course: "과학 탐구", action: "classroom", classroom: "실험실 2" });
    expect(plan.summary).toMatch(/^「과학 탐구」의 강의실을 과학실 → 실험실 2로 바꿉니다/);
    // 학기 강의실 목록에 없는 이름은 카드 전에 막고 목록을 보여 준다(#1476). 띄어쓰기만 다르면 목록의 이름으로.
    const rooms = ctx({ deps: { loadSeasonRooms: async () => ["과학실", "1-1 교실", "실험실 2"] } });
    const missing = await manageCourse.propose(rooms, { course: "과학 탐구", action: "classroom", classroom: "9-9 교실" });
    expect(missing.error).toBe("INVALID_INPUT");
    expect(missing.summary).toMatch(/이번 학기 강의실 목록에 「9-9 교실」이 없습니다\. 목록: 과학실, 1-1 교실, 실험실 2\./);
    const spaced = await manageCourse.propose(rooms, { course: "과학 탐구", action: "classroom", classroom: "1-1교실" });
    expect(spaced.input.classroom).toBe("1-1 교실");
    const ask = await manageCourse.propose(ctx(), { course: "과학 탐구", action: "invite" });
    expect(ask.summary).toMatch(/초대할 학생 이름/);
  });

  test("같은 시간에 그 강의실을 쓰는 수업이 있으면 카드 전에 막는다(#1968)", async () => {
    const other = { _id: "c9".padEnd(24, "0"), classTitle: "물리", classroom: "실험실 2", time: [{ label: "월1" }] };
    const busy = ctx({ deps: { loadTimeContext: async () => ({ formData: [], courses: [science, other], fields: [] }) } });
    const plan = await manageCourse.propose(busy, { course: "과학 탐구", action: "classroom", classroom: "실험실 2" });
    expect(plan.summary).toMatch(/같은 시간에 강의실 「실험실 2」를 쓰는 수업이 있어 바꿀 수 없습니다: 물리/);
  });
});
