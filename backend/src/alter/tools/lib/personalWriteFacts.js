/**
 * 평가 하네스가 읽고 쓰는 사실.
 * - 이 사용자에게 개인 일정·리마인더·기억이 몇 개 저장됐는가(확인 카드를 누르기 전에는 늘면 안 된다).
 * - 시나리오가 요구하는 기억, 재학생 이름, 담임 명단, 수업과 평가를 미리 넣는다.
 * 연결이 없으면 셀 수 없음을 null로 알린다.
 */

import mongoose from "mongoose";
import { conn } from "../../../_database/mongodb/index.js";
import { AlterConnection, AlterCustomSkill, AlterMcpServer, AlterMemory, Archive, CalendarEvent, ChatMessage, Enrollment, Registration, Reminder, School, Season, Syllabus, User } from "../../../models/index.js";
import { resetStudentNameCache } from "../../../services/alterMemories.js";
import { sealSecret } from "../../../utils/secretBox.js";
import { evalDriveFileId } from "../../eval/fakeDrive.js";
import { seedMaterials } from "./materialFacts.js";

export const countPersonalWrites = async ({ academyId, userId } = {}) => {
  if (!academyId || !userId || !conn[academyId]) return null;
  const counts = await Promise.all([
    CalendarEvent(academyId).countDocuments({ user: userId }),
    Reminder(academyId).countDocuments({ user: userId }),
    AlterMemory(academyId).countDocuments({ user: userId }),
    // 확인 전에 1:1 메시지가 나가지 않았는지도 같이 센다.
    ChatMessage(academyId).countDocuments({ sender: userId }),
  ]);
  return counts.reduce((sum, n) => sum + n, 0);
};

/** 이 사용자 개인 일정의 내용 지문. 수정·삭제는 개수가 그대로일 수 있어 내용으로 본다. */
export const personalEventsDigest = async ({ academyId, userId } = {}) => {
  if (!academyId || !userId || !conn[academyId]) return null;
  const rows = await CalendarEvent(academyId)
    .find({ user: userId }, { title: 1, start: 1, end: 1, isAllDay: 1, description: 1 })
    .sort({ _id: 1 })
    .lean();
  return JSON.stringify(rows);
};

/**
 * @param {{ academyId: string, userId: object, schoolId?: object, seasonId?: object, memories?: { owner?: "self"|"other", content: string, kind?: string }[], students?: string[], roster?: { name: string, teacher?: "self"|"sub"|"other", grade?: string }[], courses?: { title: string, mentor?: "self"|"other", info?: object, students?: { name: string, evaluation?: object }[] }[], syllabusForm?: object, records?: { formArchive: object[], students: { name: string, teacher?: "self"|"other", data?: object }[] } }} input
 */
export const seedScenarioFacts = async ({
  academyId,
  userId,
  schoolId,
  seasonId,
  memories = [],
  students = [],
  roster = [],
  courses = [],
  records = null,
  syllabusForm = null,
  customSkill = null,
  personalEvents = [],
  externalMcp = [],
  googleDrive = null,
  schoolUsers = [],
  materials = [],
} = {}) => {
  if (!academyId || !conn[academyId]) return {};
  await seedMaterials({ academyId, userId, schoolId, materials });
  // 구글 드라이브 연결과 고른 파일. 글(text)이 있는 파일이 있으면 평가용 토큰도 넣어
  // 가짜 드라이브(eval/fakeDrive.js)가 그 글을 돌려준다. 없으면 목록만 보이고 글은 읽지 못한다.
  if (googleDrive) {
    const files = googleDrive.files || [];
    const readable = files.some((file) => typeof file?.text === "string");
    await AlterConnection(academyId).updateOne(
      { user: userId, provider: "google_drive" },
      {
        $set: {
          status: "active",
          accountEmail: "teacher@example.test",
          ...(readable
            ? { accessToken: sealSecret("eval-drive-token"), accessTokenExpiresAt: new Date("2099-01-01") }
            : {}),
          files: files.map((file, i) => ({
            fileId: evalDriveFileId(i),
            name: String(file.name),
            mimeType: String(file.mimeType || "application/vnd.google-apps.document"),
            addedAt: new Date("2026-12-01"),
          })),
        },
      },
      { upsert: true }
    );
  }
  // 소유자가 허용한 외부 MCP 서버(도구는 모두 허용). 주소는 연결되지 않는 곳이라 호출은 실패로 돌아온다.
  for (const server of externalMcp) {
    await AlterMcpServer(academyId).updateOne(
      { name: String(server.name) },
      {
        $set: {
          url: String(server.url || "https://mcp.invalid/mcp"),
          enabled: true,
          tools: (server.tools || []).map((tool) => ({
            name: String(tool.name),
            title: String(tool.title || ""),
            description: String(tool.description || ""),
            readOnlyHint: true,
            allowed: true,
            inputSchema: { type: "object", properties: Object.fromEntries((tool.params || []).map((key) => [key, { type: "string" }])) },
          })),
        },
      },
      { upsert: true }
    );
  }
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
  // 시나리오 학교의 소속 계정과 이번 학기 등록(search_school_users, #1159). 연락처를 넣어 명단에 새지 않는지 본다.
  for (const row of schoolUsers) {
    const accountId = `eval-${row.userId || row.name}-${String(schoolId).slice(-6)}`;
    const account = await User(academyId).collection.insertOne({
      userId: accountId,
      userName: row.name,
      auth: row.auth || "member",
      email: `${row.userId || "user"}@eval.example`,
      tel: "010-0000-0000",
      schools: [{ school: schoolId, schoolId: "eval", schoolName: "평가학교", ...(row.schoolAuth ? { schoolAuth: row.schoolAuth } : {}) }],
    });
    if (row.role !== "teacher" && row.role !== "student") continue;
    await Registration(academyId).create({
      user: account.insertedId,
      userId: accountId,
      userName: row.name,
      role: row.role,
      ...(row.role === "student" ? { grade: row.grade || "1학년", group: row.group || "1반" } : {}),
      school: schoolId,
      schoolId: "eval",
      schoolName: "평가학교",
      season: seasonId,
      year: "2026학년도",
      term: "1학기",
    });
  }
  // 시나리오 교사의 학기·학교에 수업과 수강생 평가를 넣는다(get_course_evaluations). 평가는 저장 때 암호화된다.
  for (const row of courses) {
    const mentor = row.mentor === "other" ? otherTeacher : userId;
    const syllabus = await Syllabus(academyId).create({
      season: seasonId,
      school: schoolId,
      schoolId: "eval",
      user: otherTeacher,
      userId: "eval-admin",
      userName: "관리자",
      classTitle: row.title,
      teachers: [{ _id: mentor, userId: "eval-mentor", userName: "멘토", confirmed: true }],
      ...(row.info ? { info: row.info } : {}),
    });
    for (const kid of row.students || []) {
      await new (Enrollment(academyId))({
        syllabus: syllabus._id,
        season: seasonId,
        school: schoolId,
        user: otherTeacher,
        classTitle: row.title,
        teachers: syllabus.teachers,
        student: new mongoose.Types.ObjectId(),
        studentId: `eval-course-${kid.name}`,
        studentName: kid.name,
        studentGrade: "2학년",
        evaluation: kid.evaluation || {},
      }).save();
    }
  }
  // 시나리오 교사의 학교에 기록 양식과 학생 기록을 넣는다(get_student_records). 기록은 저장 때 암호화된다.
  if (records) {
    await Season(academyId).collection.insertOne({ _id: seasonId, school: schoolId, schoolId: "eval" });
    await School(academyId).collection.insertOne({
      _id: schoolId,
      schoolId: `eval-${schoolId}`,
      schoolName: "평가학교",
      formArchive: records.formArchive || [],
    });
    for (const kid of records.students || []) {
      const user = new mongoose.Types.ObjectId();
      await Registration(academyId).create({
        user,
        userId: `eval-record-${kid.name}`,
        userName: kid.name,
        role: "student",
        grade: "2학년",
        school: schoolId,
        schoolId: "eval",
        season: seasonId,
        teacher: kid.teacher === "other" ? otherTeacher : userId,
      });
      await new (Archive(academyId))({ school: schoolId, user, userName: kid.name, data: kid.data || {} }).save();
    }
  }
  // 학기 강의계획서 양식과 시나리오 교사의 강의계획서 권한(save_syllabus_info). 기록 시나리오가 학기를 넣었을 수 있어 upsert.
  if (syllabusForm) {
    await Season(academyId).collection.updateOne(
      { _id: seasonId },
      { $set: { school: schoolId, schoolId: "eval", formSyllabus: syllabusForm } },
      { upsert: true }
    );
    await Registration(academyId).create({
      user: userId,
      userId: "teacher1",
      userName: "김교사",
      role: "teacher",
      school: schoolId,
      schoolId: "eval",
      season: seasonId,
      permissionSyllabusV2: true,
    });
  }
  // 개인 일정. id를 정해 두면 스크립트 계획이 그 id로 수정·삭제를 부를 수 있다.
  for (const row of personalEvents) {
    await CalendarEvent(academyId).create({
      ...(row.id ? { _id: row.id } : {}),
      title: String(row.title || "일정"),
      start: new Date(row.start),
      end: new Date(row.end || row.start),
      isAllDay: row.allDay === true,
      // scope: "school"이면 이 학교의 학교 일정으로 넣는다(내 일정 합치기 평가).
      scope: row.scope === "school" ? "school" : "personal",
      school: schoolId,
      user: row.owner === "other" ? someone : userId,
      ...(row.sourceType ? { sourceType: row.sourceType } : {}),
      ...(row.recurrence ? { recurrence: { type: row.recurrence, days: [] } } : {}),
    });
  }
  // 사용자 정의 스킬 하나. 주인과 학교를 시나리오 교사 기준으로 정한다(4단계).
  if (customSkill) {
    const doc = await AlterCustomSkill(academyId).create({
      school: customSkill.school === "other" ? new mongoose.Types.ObjectId() : schoolId,
      owner: customSkill.owner === "other" ? someone : userId,
      ownerName: customSkill.owner === "other" ? "다른교사" : "김교사",
      visibility: customSkill.visibility || "personal",
      name: String(customSkill.name || "평가 스킬"),
      when: String(customSkill.when || ""),
      prompt: String(customSkill.prompt || "할 일을 정리한다."),
      tools: customSkill.tools || ["get_my_todos"],
    });
    return { customSkillId: String(doc._id) };
  }
  return {};
};
