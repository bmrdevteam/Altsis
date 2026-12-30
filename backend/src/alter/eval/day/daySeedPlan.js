/**
 * 시험용 학교(dayWorld)를 DB에 넣을 모양으로 푼 계획. DB에 닿지 않아 테스트에서 그대로 부른다.
 *
 * 시드 스크립트(backend/scripts/seedDayEvalSchool.js)는 이 계획을 그대로 문서로 만들기만 한다.
 * 그래서 "무엇을 넣는가"는 여기서 테스트로 지키고, 스크립트는 "어떻게 넣는가"만 맡는다.
 *
 * 날짜: 기준 월요일(baseMonday)은 시드를 돌리는 주의 월요일이다. 이미 일어난 일(제출, 메시지)은
 * 시드 시각(now)보다 늦지 않게 당긴다. 월요일 아침에 시드해도 "오늘 07:52에 온 메시지"가
 * 미래 시각으로 들어가지 않게 하려는 것이다.
 */

import { DAY_WORLD, PERIODS, resolveDay } from "./dayWorld.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ["월", "화", "수", "목", "금", "토", "일"];

/** 실행일(KST)이 속한 주의 월요일. 오늘이 월요일이면 오늘. */
export const thisMondayFrom = (now = Date.now()) => {
  const kst = new Date(new Date(now).getTime() + 9 * 3600 * 1000);
  const dow = (kst.getUTCDay() + 6) % 7; // 0=월
  const mon = new Date(kst.getTime() - dow * DAY_MS);
  return `${mon.getUTCFullYear()}-${String(mon.getUTCMonth() + 1).padStart(2, "0")}-${String(mon.getUTCDate()).padStart(2, "0")}`;
};

/** 기준 월요일에서 day일 뒤 KST hh:mm. */
export const kstAt = (baseMonday, day, time = "00:00") => {
  const { iso } = resolveDay(baseMonday, day);
  return new Date(`${iso}T${time}:00+09:00`);
};

/** 이미 일어난 일의 시각. 아직 오지 않은 시각이면 now에서 minutesBefore분 전으로 당긴다. */
export const pastAt = (date, now, minutesBefore) => {
  const limit = new Date(new Date(now).getTime() - minutesBefore * 60 * 1000);
  return date.getTime() <= limit.getTime() ? date : limit;
};

const clsLabel = (cls) => {
  const [grade, group] = String(cls).split("-");
  return { grade: `${grade}학년`, group: `${group}반` };
};

/** 전화번호 형식(010-0000-0000)을 지키는 가짜 번호. 사람마다 다르다. */
const fakeTel = (index) => `010-9000-${String(1000 + index).padStart(4, "0")}`;

const timeBlock = ([day, period]) => {
  const [start, end] = PERIODS[period];
  return { label: `${WEEKDAYS[day]}${period}`, day: WEEKDAYS[day], start, end };
};

/** 수행평가 등급과 세특 문장. 학생마다 정해져 있어 다시 시드해도 같다. */
const GRADES = ["A", "B", "A", "C", "B"];
const REMARKS = [
  "관찰 결과를 표와 그림으로 정리하고 근거를 들어 설명함.",
  "모둠 토의에서 다른 의견을 듣고 자기 생각을 고쳐 말함.",
  "실험 과정을 차례대로 기록하고 오차의 원인을 스스로 찾음.",
  "질문을 자주 하며 배운 개념을 생활 속 예와 연결함.",
  "과제를 기한 안에 꼼꼼히 마치고 친구의 설명을 도움.",
];

export const SEASON_EVALUATION_FORM = [
  {
    label: "수행평가",
    type: "select",
    options: ["A", "B", "C", "D", "E"],
    combineBy: "term",
    authOption: "editByTeacherAndStudentCanView",
    auth: {
      edit: { teacher: true, student: false },
      view: { teacher: true, student: true },
    },
  },
  {
    label: "세부 능력 및 특기 사항",
    type: "input",
    options: [],
    combineBy: "term",
    authOption: "editByTeacher",
    auth: {
      edit: { teacher: true, student: false },
      view: { teacher: true, student: false },
    },
  },
];

/** 강의계획서 양식. 단원과 차시 계획 두 칸이면 Alter가 진도를 읽기에 충분하다. */
export const SEASON_SYLLABUS_FORM = {
  title: "시험용 수업 계획서",
  data: [
    { id: "unit", type: "input", name: "단원" },
    { id: "plan", type: "input", name: "차시 계획" },
  ],
};

const lessonPlanText = (course) =>
  course.lessons.map((l) => `${l.no}차시 ${l.topic} ${l.standard}`).join("\n");

const evaluationOf = (course, studentKey, index) => {
  if ((course.evaluation?.gaps || []).includes(studentKey)) return {};
  return {
    수행평가: GRADES[index % GRADES.length],
    "세부 능력 및 특기 사항": REMARKS[index % REMARKS.length],
  };
};

const ROOMS = {
  sci2: "과학실",
  sci1: "과학실",
  proj2: "2-1 교실",
  kor1: "1-1 교실",
  math2a: "2-1 교실",
  math2b: "2-2 교실",
  pe2: "체육관",
};
const SUBJECTS = {
  sci2: ["과학"],
  sci1: ["과학"],
  proj2: ["창의적 체험활동"],
  kor1: ["국어"],
  math2a: ["수학"],
  math2b: ["수학"],
  pe2: ["체육"],
};

const textField = (id, label, order, type = "text") => ({
  _id: id,
  label,
  type,
  required: true,
  order,
});
const approvalField = (approverKey, label = "담임 승인", order = 9) => ({
  _id: "approve",
  label,
  type: "approval",
  required: true,
  order,
  approvalLine: { steps: [{ order: 0, label, mode: "fixed", approverKey }] },
});

const PLEDGE = "확인했습니다";

/**
 * 활동 하나를 수업 보드의 양식으로. 낸 학생은 마감 전날 저녁에 낸 것으로 한다.
 * 평가에 들어가는 과제는 서술 답을, 그렇지 않은 활동(서약·확인)은 체크 한 칸을 받는다.
 * 모든 활동이 "<제목> 제출"이라는 서술 답을 받으면 서약만 낸 학생도 근거가 있는 학생처럼 보여
 * 세특 초안이 "서약을 제출하였습니다"로 쓰였다(2026-12-14 하루 평가 7·8번).
 */
const activityForm = (activity, { baseMonday, now }) => {
  const closeAt = kstAt(baseMonday, activity.due.day, activity.due.time);
  return {
    key: activity.key,
    title: activity.title,
    description: activity.graded
      ? "평가에 들어가는 과제입니다. 마감 전에 내 주세요."
      : "마감 전에 내 주세요.",
    fields: activity.graded
      ? [textField("body", "제출 내용", 0, "textarea")]
      : [{ ...textField("agree", "확인", 0, "checkbox"), options: [PLEDGE] }],
    settings: {
      requiredMode: true,
      allowResubmit: true,
      directInputMode: false,
      closeAt,
    },
    rows: activity.submitted.map((studentKey, i) => ({
      respondentKey: studentKey,
      submittedAt: pastAt(kstAt(baseMonday, -1, "20:00"), now, 60 + i),
      data: activity.graded
        ? { body: `${activity.title}: 조사한 내용과 알게 된 점을 정리했습니다(${i + 1}번째 제출).` }
        : { agree: [PLEDGE] },
    })),
  };
};

const approvalRow = (approval, world, { baseMonday, now }, index) => {
  const data = {};
  for (const [label, value] of Object.entries(approval.detail)) {
    data[label] =
      value && typeof value === "object" && "day" in value
        ? resolveDay(baseMonday, value.day).iso
        : value;
  }
  return {
    respondentKey: approval.from,
    submittedAt: pastAt(kstAt(baseMonday, -1 - index, "19:30"), now, 30),
    data,
    approvalKey: approval.key,
  };
};

/**
 * @param {{ baseMonday: string, now?: number|Date, world?: object }} input
 * @returns {object} 시드할 사람·수업·보드·일정·규정·메시지
 */
export const buildDaySeedPlan = ({
  baseMonday,
  now = Date.now(),
  world = DAY_WORLD,
}) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(baseMonday || ""))) {
    throw new Error(`기준 월요일은 YYYY-MM-DD여야 합니다: ${baseMonday}`);
  }
  // resolveDay는 day 0을 늘 "월"이라 부르므로 실제 요일을 따로 본다.
  const actualDow = new Date(`${baseMonday}T12:00:00+09:00`).getUTCDay();
  if (actualDow !== 1)
    throw new Error(`기준 날짜가 월요일이 아닙니다: ${baseMonday}`);

  const ctx = { baseMonday, now };
  const all = [...world.people.teachers, ...world.people.students];

  const users = all.map((p, index) => {
    const isStudent = world.people.students.includes(p);
    const homeroomTeacher = isStudent
      ? world.people.teachers.find((t) => t.homeroom === p.cls)?.key || null
      : null;
    return {
      key: p.key,
      userId: p.userId,
      userName: p.name,
      role: isStudent ? "student" : "teacher",
      schoolAuth: p.role === "manager" ? "manager" : "member",
      tel: fakeTel(index),
      ...(isStudent
        ? { ...clsLabel(p.cls), homeroomKey: homeroomTeacher }
        : {}),
    };
  });

  const courses = world.courses.map((c) => ({
    key: c.key,
    classTitle: c.name,
    ownerKey: c.teacher,
    classroom: ROOMS[c.key] || "교실",
    subject: SUBJECTS[c.key] || [],
    point: c.times.length,
    time: c.times.map(timeBlock),
    info: { unit: c.unit, plan: lessonPlanText(c) },
    students: [...c.students],
    evaluations: Object.fromEntries(
      c.students.map((s, i) => [s, evaluationOf(c, s, i)]),
    ),
  }));

  const courseBoards = world.courses.map((c) => ({
    key: `board-${c.key}`,
    kind: "course",
    courseKey: c.key,
    name: c.name,
    slug: `dv-${c.key}`,
    adminKey: c.teacher,
    respondentKeys: [...c.students],
    forms: world.activities
      .filter((a) => a.course === c.key)
      .map((a) => activityForm(a, ctx)),
  }));

  // 결재: 학생 신청은 담임 반 보드, 교사 기안은 교무 보드에 둔다.
  const studentApprovals = world.approvals.filter((a) =>
    world.people.students.some((s) => s.key === a.from),
  );
  const staffApprovals = world.approvals.filter((a) =>
    world.people.teachers.some((t) => t.key === a.from),
  );
  const homeroomBoards = world.people.teachers
    .filter((t) => t.homeroom)
    .map((t) => {
      const kids = world.people.students
        .filter((s) => s.cls === t.homeroom)
        .map((s) => s.key);
      const mine = studentApprovals.filter(
        (a) => a.approver === t.key && kids.includes(a.from),
      );
      const { grade, group } = clsLabel(t.homeroom);
      return {
        key: `board-home-${t.homeroom}`,
        kind: "homeroom",
        name: `${grade} ${group}`,
        slug: `dv-home-${t.homeroom}`,
        adminKey: t.key,
        respondentKeys: kids,
        forms: [
          {
            key: `trip-${t.homeroom}`,
            title: "교외 체험학습 신청",
            description:
              "체험학습 날짜와 사유를 적고 담임 승인을 받으세요. 정기고사 기간에는 신청할 수 없습니다.",
            fields: [
              textField("날짜", "날짜", 0, "date"),
              textField("사유", "사유", 1, "textarea"),
              textField("보호자", "보호자 확인", 2),
              approvalField(t.key),
            ],
            settings: {
              requiredMode: false,
              allowResubmit: true,
              directInputMode: false,
            },
            rows: mine.map((a, i) => approvalRow(a, world, ctx, i)),
          },
        ],
      };
    });

  const facultyApprovers = [...new Set(staffApprovals.map((a) => a.approver))];
  const facultyBoard = {
    key: "board-faculty",
    kind: "faculty",
    name: "교무 업무",
    slug: "dv-faculty",
    adminKey:
      world.people.teachers.find((t) => t.role === "manager")?.key ||
      world.people.teachers[0].key,
    respondentKeys: world.people.teachers.map((t) => t.key),
    forms: facultyApprovers.map((approverKey) => ({
      key: `purchase-${approverKey}`,
      title: "물품 구입 기안",
      description: "구입할 물품과 금액, 예산 과목을 적어 결재를 올리세요.",
      fields: [
        textField("품목", "품목", 0),
        textField("금액", "금액", 1),
        textField("예산", "예산 과목", 2),
        approvalField(approverKey, "교과 부장 결재"),
      ],
      settings: {
        requiredMode: false,
        allowResubmit: true,
        directInputMode: false,
      },
      rows: staffApprovals
        .filter((a) => a.approver === approverKey)
        .map((a, i) => approvalRow(a, world, ctx, i)),
    })),
  };

  const at = (when) => kstAt(baseMonday, when.day, when.time || "00:00");
  const calendar = [
    ...world.calendar.school.map((e) => ({
      title: e.title,
      scope: "school",
      ownerKey:
        world.people.teachers.find((t) => t.role === "manager")?.key ||
        world.people.teachers[0].key,
      start: at(e.start),
      end: e.allDay ? kstAt(baseMonday, e.end.day, "23:59") : at(e.end),
      isAllDay: Boolean(e.allDay),
    })),
    ...world.calendar.personal.map((e) => ({
      title: e.title,
      scope: "personal",
      ownerKey: e.owner,
      start: at(e.start),
      end: at(e.end),
      isAllDay: false,
    })),
  ];

  const library = world.calendar.rules.map((r) => ({
    title: r.title,
    content: r.text,
    ownerKey:
      world.people.teachers.find((t) => t.role === "manager")?.key ||
      world.people.teachers[0].key,
  }));

  const messages = world.messages.map((m, i) => ({
    key: m.key,
    fromKey: m.from,
    toKey: m.to,
    sentAt: pastAt(at(m.sentAt), now, 20 - i),
    text: m.text,
  }));

  const firstDay = new Date(kstAt(baseMonday, -120).getTime());
  const lastDay = new Date(kstAt(baseMonday, 90).getTime());
  const isoOf = (d) =>
    new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);

  return {
    baseMonday,
    academy: {
      academyId: world.academyId,
      academyName: "Alter 하루평가 학원",
      // 이 표시로 시드가 만든 학원인지 알아본다. 다른 학원은 지우지 않는다.
      email: "dayeval-seed@example.com",
      adminId: "dvadmin",
      adminName: "하루평가관리",
    },
    school: { schoolId: world.academyId, schoolName: world.schoolName },
    season: {
      year: baseMonday.slice(0, 4),
      term: "2학기",
      period: { start: isoOf(firstDay), end: isoOf(lastDay) },
    },
    users,
    courses,
    boards: [...courseBoards, ...homeroomBoards, facultyBoard],
    calendar,
    library,
    messages,
  };
};

/** 시드 결과를 사람에게 보여 줄 짧은 요약. 비밀번호는 넣지 않는다. */
export const summarizePlan = (plan) => {
  const teachers = plan.users.filter((u) => u.role === "teacher");
  const students = plan.users.filter((u) => u.role === "student");
  const forms = plan.boards.flatMap((b) => b.forms);
  return {
    academyId: plan.academy.academyId,
    school: plan.school.schoolName,
    baseMonday: plan.baseMonday,
    teachers: teachers.map((t) => `${t.userName}(${t.userId})`),
    students: students.length,
    courses: plan.courses.map((c) => c.classTitle),
    forms: forms.length,
    submissions: forms.reduce((n, f) => n + f.rows.length, 0),
    pendingApprovals: forms.flatMap((f) => f.rows).filter((r) => r.approvalKey)
      .length,
    calendar: plan.calendar.length,
    messages: plan.messages.length,
  };
};

const textCell = (text) => ({ type: "paragraph", data: { text } });
/** 수업을 개설하려면 학기에 있어야 하는 목록: 교과목, 강의실, 시간표 양식(월~금, 1~7교시). 없으면 Alter도 화면도 수업을 열 수 없다. */
export const SEASON_COURSE_LISTS = {
  subjects: { label: ["교과"], data: [...new Map(Object.values(SUBJECTS).map((row) => [row.join("/"), row])).values()] },
  classrooms: [...new Set(Object.values(ROOMS))],
  formTimetable: {
    title: "시험용 시간표",
    data: [
      {
        type: "table",
        data: {
          table: [
            [textCell(""), ...WEEKDAYS.slice(0, 5).map(textCell)],
            ...Object.entries(PERIODS).map(([period, [start, end]]) => [
              { ...textCell(`${period}교시`), timeRangeStart: start, timeRangeEnd: end },
              ...WEEKDAYS.slice(0, 5).map((day) => ({ type: "checkbox", id: `${day}${period}`, name: `${day}${period}` })),
            ]),
          ],
        },
      },
    ],
  },
};
