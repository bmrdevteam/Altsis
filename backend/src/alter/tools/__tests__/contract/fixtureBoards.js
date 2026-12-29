/**
 * 계약 시험의 보드·활동(계획 4묶음: 제출 현황·응답 정리·활동 읽기). 명단 학교(fixtureRoster.js) 위에 보드 여섯과 활동을 둔다.
 * 도구와 화면이 갈릴 만한 경우를 일부러 넣는다.
 * - 남의 수업 보드의 작성자: 이교사는 김교사의 문학탐구 보드에서 writer다. 화면은 기록 전체를 열어 주고, 도구는 담당 수업만 본다.
 * - 응답자만인 교사 보드: 이교사는 교사팀 보드에서 respondent라 화면에서 제 응답만 본다.
 * - 대상 밖 제출과 응답 초안: 김교사(보드 만든 이)가 낸 응답, 최학생의 저장만 한 응답.
 * - 안내 글 문항(content): 활동 탭 카드는 항목 수에서 뺀다.
 * - 웹앱 활동(kind app): 활동 탭에 나오지 않는다.
 * - 비공개 초안: 만든 사람에게만 보인다.
 * - 지난 학기 보드: 교사 그룹으로 열었지만 이 사람들은 그 학기에 등록이 없다.
 * - 지운 보드와 다른 학교 보드: 어느 쪽에도 나오면 안 된다.
 * 메모리 DB에서만 쓴다(eval/mongo.js).
 */
import mongoose from "mongoose";
import { AltForm, AltSheetRow, Board } from "../../../../models/index.js";
import { EVAL_ACADEMY } from "../../../eval/mongo.js";
import { OTHER_SCHOOL, PAST_SEASON_ID, PEOPLE, SCHOOL } from "./fixtureSchool.js";
import { STUDENTS, seedContractRoster } from "./fixtureRoster.js";

const oid = () => new mongoose.Types.ObjectId();
const SHEET = oid();

export const BOARD_IDS = {
  lit: oid(),
  sci: oid(),
  team: oid(),
  past: oid(),
  gone: oid(),
  other: oid(),
};

/** 비교하는 활동 이름. 이름이 비교 키라 모두 다르다. */
export const FORMS = {
  survey: "독서 감상 설문",
  draft: "독서 퀴즈 초안",
  app: "독서 웹앱",
  report: "실험 보고서",
  training: "연수 신청",
  lookback: "1학기 회고",
  gone: "지운 보드 설문",
  other: "옆학교 설문",
};

const by = (p) => ({ creator: p._id, creatorId: p.userId, creatorName: p.userName });

const board = (key, name, creator, { school = SCHOOL, ...rest } = {}) => ({
  _id: BOARD_IDS[key],
  school: school._id,
  schoolId: school.schoolId,
  schoolName: school.schoolName,
  name,
  slug: `ct-${key}`,
  ...by(creator),
  ...rest,
});

const roles = (pairs) => Object.fromEntries(pairs.map(([p, role]) => [String(p._id), role]));

const field = (label, type, extra = {}) => ({ _id: oid().toString(), label, type, ...extra });

const form = (title, boardKey, creator, { school = SCHOOL, fields, ...rest }) => ({
  _id: oid(),
  board: BOARD_IDS[boardKey],
  school: school._id,
  title,
  ...by(creator),
  fields,
  ...rest,
});

const row = (target, who, { draft = false, at = "2026-12-15T01:00:00.000Z" } = {}) => ({
  sheet: SHEET,
  form: target._id,
  board: target.board,
  _respondent: who._id,
  _respondentId: who.userId,
  _respondentName: who.userName,
  data: { [target.fields[target.fields.length - 1]._id]: "응답" },
  _submittedAt: draft ? undefined : new Date(at),
  _updatedAt: new Date(at),
  isDraft: draft,
  isActive: true,
});

/** 명단 학교 + 보드·활동·응답. 활동은 이름으로 꺼내 쓴다. */
export const seedContractBoards = async () => {
  const roster = await seedContractRoster();
  const { courses } = roster;
  const { teacher, otherTeacher, schoolManager, student } = PEOPLE;
  const { choi, jung, kang } = STUDENTS;

  await Board(EVAL_ACADEMY).create([
    board("lit", "문학탐구 보드", teacher, {
      syllabus: courses["문학탐구"]._id,
      altBoardRole: roles([
        [student, "respondent"],
        [choi, "respondent"],
        [otherTeacher, "writer"],
      ]),
    }),
    board("sci", "과학실험 보드", otherTeacher, {
      syllabus: courses["과학실험"]._id,
      altBoardRole: roles([
        [jung, "respondent"],
        [kang, "respondent"],
      ]),
    }),
    board("team", "교사팀 보드", schoolManager, {
      altBoardRole: roles([
        [teacher, "writer"],
        [otherTeacher, "respondent"],
      ]),
    }),
    board("past", "1학기 교사 보드", schoolManager, {
      scope: "season",
      season: PAST_SEASON_ID,
      seasonYear: "2026학년도",
      seasonTerm: "1",
      members: { groups: { manager: false, teacher: true, student: false }, users: [] },
    }),
    board("gone", "지운 보드", teacher, { isActive: false, altBoardRole: roles([[choi, "respondent"]]) }),
    board("other", "옆학교 보드", teacher, { school: OTHER_SCHOOL, altBoardRole: roles([[STUDENTS.yoon, "respondent"]]) }),
  ]);

  const made = await AltForm(EVAL_ACADEMY).create([
    form(FORMS.survey, "lit", teacher, {
      fields: [
        field("읽기 전에", "content", { content: "이번 달 읽은 책을 떠올려 보세요." }),
        field("가장 좋았던 책", "radio", { options: ["어린 왕자", "모모"], required: true }),
        field("한 줄 감상", "text"),
      ],
      settings: { allowResubmit: false, closeAt: new Date("2099-12-24T14:59:00.000Z") }, // 마감이 있지만 아직 열린 설문 — 가까운 날짜를 적으면 그날이 지난 뒤 시험이 뒤집힌다(2026-12-24에 그랬다)
    }),
    form(FORMS.draft, "lit", teacher, { isDraft: true, fields: [field("작가는?", "radio", { options: ["생텍쥐페리", "엔데"] })] }),
    form(FORMS.app, "lit", teacher, { kind: "app", fields: [] }),
    form(FORMS.report, "sci", otherTeacher, { fields: [field("결과", "textarea")] }),
    form(FORMS.training, "team", schoolManager, { fields: [field("연수", "select", { options: ["AI 수업", "상담"] })] }),
    form(FORMS.lookback, "past", schoolManager, { fields: [field("돌아보기", "textarea")] }),
    form(FORMS.gone, "gone", teacher, { fields: [field("의견", "text")] }),
    form(FORMS.other, "other", teacher, { school: OTHER_SCHOOL, fields: [field("의견", "text")] }),
  ]);
  const forms = Object.fromEntries(made.map((doc) => [doc.title, doc.toObject()]));

  await AltSheetRow(EVAL_ACADEMY).create([
    row(forms[FORMS.survey], student),
    row(forms[FORMS.survey], choi, { draft: true }),
    row(forms[FORMS.survey], teacher, { at: "2026-12-15T02:00:00.000Z" }),
    row(forms[FORMS.report], jung),
    row(forms[FORMS.training], otherTeacher),
    row(forms[FORMS.gone], choi),
    row(forms[FORMS.other], STUDENTS.yoon),
  ]);
  return { ...roster, forms };
};
