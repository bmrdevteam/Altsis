/**
 * 계약 시험의 낼 양식(계획 7묶음: 내 양식 찾기). 보드 자료(fixtureBoards.js) 위에 교사팀 보드의 신청 양식 둘을 더한다.
 * - 마감된 양식: closeAt이 지났다. 화면은 「양식이 마감되었습니다.」로 막는다.
 * - 아직 열리지 않은 양식: openAt이 먼 뒤다. 화면은 「양식이 아직 공개되지 않았습니다.」로 막는다.
 * 보드 자료의 활동(비공개 초안, 웹앱, 지난 학기 보드, 지운 보드, 다른 학교 보드)도 함께 비교한다.
 * 메모리 DB에서만 쓴다(eval/mongo.js).
 */
import mongoose from "mongoose";
import { AltForm } from "../../../../models/index.js";
import { EVAL_ACADEMY } from "../../../eval/mongo.js";
import { PEOPLE, SCHOOL } from "./fixtureSchool.js";
import { BOARD_IDS, FORMS, seedContractBoards } from "./fixtureBoards.js";

const oid = () => new mongoose.Types.ObjectId();

export const FILING_FORMS = {
  closed: "조퇴 신청",
  notYet: "체험학습 신청",
};

/** 비교하는 양식 이름 전부(보드 자료 + 이 파일). */
export const ALL_FORM_TITLES = [...Object.values(FORMS), ...Object.values(FILING_FORMS)];

const teamForm = (title, settings) => {
  const { schoolManager } = PEOPLE;
  return {
    _id: oid(),
    board: BOARD_IDS.team,
    school: SCHOOL._id,
    title,
    creator: schoolManager._id,
    creatorId: schoolManager.userId,
    creatorName: schoolManager.userName,
    fields: [{ _id: oid().toString(), label: "사유", type: "text" }],
    settings,
  };
};

/** 보드 자료 + 신청 양식 둘. 양식은 이름으로 꺼내 쓴다. */
export const seedContractFiling = async () => {
  const seeded = await seedContractBoards();
  const made = await AltForm(EVAL_ACADEMY).create([
    teamForm(FILING_FORMS.closed, { closeAt: new Date("2026-01-01T00:00:00.000Z") }),
    teamForm(FILING_FORMS.notYet, { openAt: new Date("2099-01-01T00:00:00.000Z") }),
  ]);
  const forms = { ...seeded.forms, ...Object.fromEntries(made.map((doc) => [doc.title, doc.toObject()])) };
  return { ...seeded, forms };
};
