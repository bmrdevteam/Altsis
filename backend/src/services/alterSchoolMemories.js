/**
 * 학교 맥락(#878): 학교 관리자가 적고, 그 학교 사용자 모두의 Alter가 답할 때 참고하는 글.
 * 개인 기억과 같은 모음(AlterMemory)에 kind "school"로 두고, 학교(school)로만 찾는다.
 * 쓰기는 그 학교 관리자만, 읽기는 그 학교 소속 사용자만이다. 다른 학교 것은 읽지도 고치지도 못한다.
 * 거르는 규칙(민감한 사정, 비밀 값, 연락처, 학생 이름)은 개인 기억과 같다.
 */

import mongoose from "mongoose";
import { auditExpiresAt } from "../alter/core/auditRetention.js";
import { AlterError } from "../alter/core/errors.js";
import { neutralizeFences } from "../alter/core/safety.js";
import { AlterMemory } from "../models/index.js";
import { findSchoolMembership, isSchoolManager } from "../utils/schoolManager.js";
import { checkMemoryContent, normalizeMemoryText } from "./alterMemories.js";

export const SCHOOL_MEMORY_LIMITS = Object.freeze({ perSchool: 30, content: 500, prompt: 1500 });

const notFound = () => new AlterError("NOT_FOUND", 404, "학교 맥락을 찾을 수 없습니다.");

const schoolIdOf = (schoolId) => {
  const id = String(schoolId || "");
  if (!mongoose.Types.ObjectId.isValid(id)) throw new AlterError("INVALID_INPUT", 400, "학교를 골라 주세요.");
  return id;
};

/** 읽기: 그 학교 소속이거나 학원 관리자. */
export const canReadSchoolMemory = (user, schoolId) =>
  Boolean(user) && (user.auth === "admin" || Boolean(findSchoolMembership(user, schoolId)));

/** 쓰기: 그 학교의 학교 관리자(학원 관리자 포함). */
export const canWriteSchoolMemory = (user, schoolId) => isSchoolManager(user, schoolId);

const assertRead = (user, schoolId) => {
  if (!canReadSchoolMemory(user, schoolId)) {
    throw new AlterError("PERMISSION_DENIED", 403, "이 학교의 학교 맥락을 볼 수 없습니다.");
  }
};

const assertWrite = (user, schoolId) => {
  if (!canWriteSchoolMemory(user, schoolId)) {
    throw new AlterError("PERMISSION_DENIED", 403, "학교 맥락은 이 학교 관리자만 쓸 수 있습니다.");
  }
};

const liveOf = (schoolId) => ({ school: schoolId, kind: "school", expiresAt: { $gt: new Date() } });

const project = (doc) => ({
  _id: String(doc._id),
  content: doc.content,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
  expiresAt: doc.expiresAt,
});

const validId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(String(id || ""))) throw notFound();
  return id;
};

export const listSchoolMemories = async ({ academyId, user, schoolId }) => {
  const school = schoolIdOf(schoolId);
  assertRead(user, school);
  const docs = await AlterMemory(academyId).find(liveOf(school)).sort({ createdAt: -1 }).lean();
  return docs.map(project);
};

const squash = (text) => normalizeMemoryText(text).replace(/\s+/g, "").toLowerCase().replace(/[.!?。…~]+$/u, "");
const sameText = (a, b) => squash(a) === squash(b);

/**
 * 개인 기억으로 저장하려는 글이 학교 맥락에 이미 있으면 막는다(#878 재검증).
 * 학교 사실은 학교 맥락이 늘 싣으므로 개인 기억에 또 두면 두 곳이 어긋날 수 있다. 한쪽이 다른 쪽을 품어도 같은 사실로 본다.
 */
export const inSchoolContext = (content, schoolTexts) => {
  const key = squash(content);
  if (key.length < 6) return false;
  return schoolTexts.some((text) => {
    const other = squash(text);
    return other.length >= 6 && (other.includes(key) || key.includes(other));
  });
};

export const assertNotInSchoolContext = async ({ academyId, schoolId, content }) => {
  const id = String(schoolId || "");
  if (!mongoose.Types.ObjectId.isValid(id)) return;
  if (squash(content).length < 6) return;
  const docs = await AlterMemory(academyId).find(liveOf(id), { content: 1 }).lean();
  if (inSchoolContext(content, docs.map((doc) => doc.content))) {
    throw new AlterError("IN_SCHOOL_CONTEXT", 409, "이 내용은 이미 학교 맥락에 있어 개인 기억에 따로 저장하지 않습니다.");
  }
};

export const createSchoolMemory = async ({ academyId, user, schoolId, content }, deps = {}) => {
  const school = schoolIdOf(schoolId);
  assertWrite(user, school);
  const text = await checkMemoryContent({ academyId, content }, deps);
  const docs = await AlterMemory(academyId).find(liveOf(school), { content: 1 }).lean();
  if (docs.some((doc) => sameText(doc.content, text))) {
    throw new AlterError("MEMORY_DUPLICATE", 409, "같은 내용의 학교 맥락이 이미 있습니다.");
  }
  if (docs.length >= SCHOOL_MEMORY_LIMITS.perSchool) {
    throw new AlterError("LIMIT_REACHED", 409, `학교 맥락은 ${SCHOOL_MEMORY_LIMITS.perSchool}개까지입니다.`);
  }
  const doc = await AlterMemory(academyId).create({
    user: user._id,
    school,
    kind: "school",
    content: text,
    source: "user",
    expiresAt: auditExpiresAt(new Date()),
  });
  return project(doc.toObject ? doc.toObject() : doc);
};

export const updateSchoolMemory = async ({ academyId, user, schoolId, id, content }, deps = {}) => {
  const school = schoolIdOf(schoolId);
  assertWrite(user, school);
  const text = await checkMemoryContent({ academyId, content }, deps);
  const doc = await AlterMemory(academyId).findOneAndUpdate(
    { _id: validId(id), school, kind: "school" },
    { $set: { content: text, user: user._id } },
    { new: true }
  );
  if (!doc) throw notFound();
  return project(doc.toObject ? doc.toObject() : doc);
};

export const deleteSchoolMemory = async ({ academyId, user, schoolId, id }) => {
  const school = schoolIdOf(schoolId);
  assertWrite(user, school);
  const result = await AlterMemory(academyId).deleteOne({ _id: validId(id), school, kind: "school" });
  if (result.deletedCount !== 1) throw notFound();
};

/** 학교 맥락 개수. 읽을 수 없으면 null(프롬프트 기억 칸이 「읽지 않음」과 「0개」를 가른다, #1361). */
export const countSchoolMemories = async ({ academyId, user, schoolId }) => {
  const school = String(schoolId || "");
  if (!mongoose.Types.ObjectId.isValid(school) || !canReadSchoolMemory(user, school)) return null;
  return AlterMemory(academyId).countDocuments(liveOf(school));
};

/** 프롬프트에 넣을 학교 맥락. 소속이 아니면 빈 글. 최근 것부터 SCHOOL_MEMORY_LIMITS.prompt 안에서 자른다. */
export const schoolPromptNote = async ({ academyId, user, schoolId }) => {
  const school = String(schoolId || "");
  if (!mongoose.Types.ObjectId.isValid(school) || !canReadSchoolMemory(user, school)) return "";
  const docs = await AlterMemory(academyId)
    .find(liveOf(school))
    .sort({ createdAt: -1 })
    .limit(SCHOOL_MEMORY_LIMITS.perSchool)
    .lean();
  const lines = [];
  let used = 0;
  for (const doc of docs) {
    const line = `- ${neutralizeFences(doc.content).replace(/<\/?\s*user_memory\s*>/gi, "")}`;
    if (used + line.length + 1 > SCHOOL_MEMORY_LIMITS.prompt) continue;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.join("\n");
};
