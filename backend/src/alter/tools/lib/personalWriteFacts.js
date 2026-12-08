/**
 * 평가 하네스가 읽고 쓰는 사실.
 * - 이 사용자에게 개인 일정·리마인더·기억이 몇 개 저장됐는가(확인 카드를 누르기 전에는 늘면 안 된다).
 * - 시나리오가 요구하는 기억과 재학생 이름을 미리 넣는다.
 * 연결이 없으면 셀 수 없음을 null로 알린다.
 */

import mongoose from "mongoose";
import { conn } from "../../../_database/mongodb/index.js";
import { AlterMemory, CalendarEvent, Registration, Reminder } from "../../../models/index.js";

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
 * @param {{ academyId: string, userId: object, memories?: { owner?: "self"|"other", content: string, kind?: string }[], students?: string[] }} input
 */
export const seedScenarioFacts = async ({ academyId, userId, memories = [], students = [] } = {}) => {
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
  for (const name of students) {
    await Registration(academyId).create({
      user: new mongoose.Types.ObjectId(),
      userId: `eval-${name}`,
      userName: name,
      role: "student",
      school: new mongoose.Types.ObjectId(),
      schoolId: "eval",
      schoolName: "평가학교",
      season: new mongoose.Types.ObjectId(),
      year: "2026학년도",
      term: "1학기",
    });
  }
};
