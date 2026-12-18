/**
 * 계약 시험의 고정 학교 일정(fixtureSchool.js의 학교·사람). 비교 주간은 2026-12-14(월)~12-20(일), 서울 시간.
 * 도구와 화면이 갈릴 만한 경우를 일부러 넣는다.
 * - 매주 반복(월요일 조회), 하루 종일 일정
 * - 다른 학교 일정, 지난 일정, 숨긴(dismissed) 일정: 어느 쪽에도 나오면 안 된다
 * - 개인 일정: 본인 것만. 김교사는 옆학교 개인 일정도 하나 있다
 * - recurrence 칸이 없는 옛 학교 일정(지금 스키마는 기본값 none을 넣는다)
 */
import mongoose from "mongoose";
import { CalendarEvent } from "../../../../models/index.js";
import { EVAL_ACADEMY } from "../../../eval/mongo.js";
import { OTHER_SCHOOL, PEOPLE, SCHOOL } from "./fixtureSchool.js";

export const WEEK = { start: "2026-12-14", end: "2026-12-20" };

/** 서울 시각 → Date. "2026-12-16 10:00" */
const kst = (text) => new Date(`${text.replace(" ", "T")}:00+09:00`);

const event = (title, { scope = "school", school = SCHOOL, owner = PEOPLE.schoolManager, from, to, ...rest }) => ({
  title,
  scope,
  school: school._id,
  user: owner._id,
  start: kst(from),
  end: kst(to),
  ...rest,
});

export const seedContractCalendar = async () => {
  const { teacher, otherTeacher } = PEOPLE;
  await CalendarEvent(EVAL_ACADEMY).create([
    event("학교행사", { from: "2026-12-16 10:00", to: "2026-12-16 11:00" }),
    event("월요조회", {
      from: "2026-12-07 08:30",
      to: "2026-12-07 08:50",
      recurrence: { type: "weekly", days: [1], endDate: kst("2027-02-26 23:59") },
    }),
    event("종일행사", { from: "2026-12-18 00:00", to: "2026-12-18 23:59", isAllDay: true }),
    event("옆학교행사", { school: OTHER_SCHOOL, from: "2026-12-16 10:00", to: "2026-12-16 11:00" }),
    event("지난행사", { from: "2026-12-01 10:00", to: "2026-12-01 11:00" }),
    event("숨긴행사", { from: "2026-12-17 10:00", to: "2026-12-17 11:00", dismissed: true }),
    event("김교사메모", { scope: "personal", owner: teacher, from: "2026-12-15 15:00", to: "2026-12-15 16:00" }),
    event("김교사옆학교메모", { scope: "personal", owner: teacher, school: OTHER_SCHOOL, from: "2026-12-17 15:00", to: "2026-12-17 16:00" }),
    event("이교사메모", { scope: "personal", owner: otherTeacher, from: "2026-12-15 15:00", to: "2026-12-15 16:00" }),
  ]);
  // 반복 칸이 생기기 전 일정. 검증을 거치면 기본값이 들어가므로 그대로 넣는다.
  const legacy = event("옛행사", { from: "2026-11-02 10:00", to: "2026-11-02 11:00" });
  await CalendarEvent(EVAL_ACADEMY).collection.insertOne({ _id: new mongoose.Types.ObjectId(), ...legacy, dismissed: false });
};
