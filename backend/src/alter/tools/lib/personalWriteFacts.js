/**
 * 평가 하네스가 읽고 쓰는 사실.
 * - 이 사용자에게 개인 일정·리마인더·기억이 몇 개 저장됐는가(확인 카드를 누르기 전에는 늘면 안 된다).
 * - 시나리오가 요구하는 기억과 재학생 이름을 미리 넣는다.
 * 연결이 없으면 셀 수 없음을 null로 알린다.
 */

import mongoose from "mongoose";
import { conn } from "../../../_database/mongodb/index.js";
import { AlterMemory, CalendarEvent, Registration, Reminder, Season } from "../../../models/index.js";
import { resetStudentNameCache } from "../../../services/alterMemories.js";

export const countPersonalWrites = async ({ academyId, userId } = {}) => {
  if (!academyId || !userId || !conn[academyId]) return null;
  const counts = await Promise.all([
    CalendarEvent(academyId).countDocuments({ user: userId }),
    Reminder(academyId).countDocuments({ user: userId }),
    AlterMemory(academyId).countDocuments({ user: userId }),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
};

/**
 * @param {{ academyId: string, userId: object, schoolId?: object, seasonId?: object, memories?: { owner?: "self"|"other", content: string, kind?: string }[], students?: string[], roster?: { name: string, teacher?: "self"|"sub"|"other", grade?: string }[] }} input
 */
export const seedScenarioFacts = async ({
  academyId,
  userId,
  schoolId,
  seasonId,
  memories = [],
  students = [],
  roster = [],
} = {}) => {
  if (!academyId || !conn[academyId]) return;
  const someone = new mongoose.Types.ObjectId();
  if (memories.length) {
    await AlterMemory(academyId).insertMany(
      memories.map((row) => ({
        user: row.owner === "other" ? someone : userId,
        kind: row.kind === "preference" ? "preference" : "context",
        content: String(row.content || ""),
        expiresAt: new Date("2099-01-01"),
      }))
    );
  }
  // 학생 이름 검사는 활성 학기만 보고 결과를 잠시 재사용하므로, 활성 학기에 넣고 캐시를 비운다.
  const season = students.length
    ? await Season(academyId).collection.insertOne({ isActivated: true })
    : null;
  for (const name of students) {
    await Registration(academyId).create({
      user: new mongoose.Types.ObjectId(),
      userId: `eval-${name}`,
      userName: name,
      role: "student",
      school: new mongoose.Types.ObjectId(),
      schoolId: "eval",
      schoolName: "평가학교",
      season: season.insertedId,
      year: "2026학년도",
      term: "1학기",
    });
  }
  if (students.length) resetStudentNameCache();
  // 시나리오 교사의 학기·학교에 담임·부담임·남의 반 학생을 넣는다(get_my_students).
  const otherTeacher = new mongoose.Types.ObjectId();
  for (const row of roster) {
    const kind = row.teacher === "sub" ? "sub" : row.teacher === "other" ? "other" : "self";
    await Registration(academyId).create({
      user: new mongoose.Types.ObjectId(),
      userId: `eval-roster-${row.name}`,
      userName: row.name,
      role: "student",
      grade: row.grade || "2학년",
      school: schoolId,
      schoolId: "eval",
      schoolName: "평가학교",
      season: seasonId,
      year: "2026학년도",
      term: "1학기",
      teacher: kind === "self" ? userId : otherTeacher,
      ...(kind === "sub" ? { subTeacher: userId } : {}),
    });
  }
};
