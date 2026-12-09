/**
 * Alter 기억: 사용자가 명시적으로 저장한 선호와 맥락.
 * 저장 경로는 설정 화면 직접 입력과, 대화에서 확인 카드를 누른 경우 두 가지뿐이다.
 * 본인 것만 읽고 고치고 지운다. 학생 이름, 상담·생활지도, 연락처는 저장하지 않는다.
 */

import mongoose from "mongoose";
import { auditExpiresAt } from "../alter/core/auditRetention.js";
import { AlterError } from "../alter/core/errors.js";
import { maskSensitiveText, neutralizeFences } from "../alter/core/safety.js";
import { AlterMemory, Registration, Season } from "../models/index.js";

export const MEMORY_LIMITS = Object.freeze({ perUser: 50, content: 500, prompt: 2000 });
export const MEMORY_KINDS = Object.freeze(["preference", "context"]);

/** 상담·생활지도와 민감한 학생 사정. 기억으로 남기지 않는다. */
const SENSITIVE_RE =
  /(상담|생활\s*지도|징계|학교\s*폭력|학폭|가정\s*사|가정\s*형편|병력|진단|투약|자해|학대|선도)/;

const invalid = (message) => new AlterError("INVALID_INPUT", 400, message);

/** 보이지 않는 문자. 저장할 글과 검사할 글 모두에서 뺀다. */
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD]/g;

/** 저장할 글: 유니코드 정규화(NFC), 보이지 않는 문자 제거, 공백 하나로. */
export const normalizeMemoryText = (content) =>
  String(content || "")
    .normalize("NFC")
    .replace(INVISIBLE_RE, "")
    .replace(/\s+/g, " ")
    .trim();

/** 검사용 글: 띄어쓰기와 숫자 사이 구분자를 없앤다. "상 담", "010 1234 5678", "김 철수"를 잡는다. */
const compactForCheck = (text) =>
  text.replace(/(\d)[\s.\-()/]+(?=\d)/g, "$1").replace(/\s+/g, "");

/** 휴대폰·지역번호 전화. 구분자를 없앤 뒤 본다. */
const PHONE_RE = /(?<!\d)0(1[016789]|[2-6]\d?)\d{7,8}(?!\d)/;

const NAME_TTL_MS = 5 * 60 * 1000;
const nameCache = new Map();

/** 활성 학기의 재학생 이름. 두 글자 이상만 본다. 학원별로 5분 동안 재사용한다. */
export const findStudentNames = async (academyId) => {
  const cached = nameCache.get(academyId);
  if (cached && cached.at > Date.now() - NAME_TTL_MS) return cached.names;
  const seasons = await Season(academyId).find({ isActivated: true }, { _id: 1 }).lean();
  const names = await Registration(academyId).distinct("userName", {
    role: "student",
    season: { $in: seasons.map((row) => row._id) },
  });
  const cleaned = names
    .map((name) => normalizeMemoryText(name).replace(/\s+/g, ""))
    .filter((name) => name.length >= 2);
  nameCache.set(academyId, { at: Date.now(), names: cleaned });
  return cleaned;
};

export const resetStudentNameCache = () => nameCache.clear();

/** 기억은 선생님과 관리자만 쓴다. 학생 계정은 학기 등록에 교사 역할이 없다. */
export const assertMemoryAuthor = async ({ academyId, user }) => {
  if (["owner", "admin", "manager"].includes(String(user?.auth || ""))) return;
  const teacher = await Registration(academyId).exists({ user: user?._id, role: "teacher" });
  if (!teacher) throw new AlterError("PERMISSION_DENIED", 403, "Alter 기억은 선생님만 사용할 수 있습니다.");
};

/**
 * 저장할 문장을 정리하고 막을 내용을 거른다. 거르면 AlterError를 던진다.
 * 거른 이유에 학생 이름은 다시 적지 않는다.
 */
export const checkMemoryContent = async ({ academyId, content }, deps = {}) => {
  const text = normalizeMemoryText(content);
  if (!text) throw invalid("기억할 내용이 필요합니다.");
  if (text.length > MEMORY_LIMITS.content) {
    throw invalid(`기억은 ${MEMORY_LIMITS.content}자까지입니다.`);
  }
  const compact = compactForCheck(text);
  if (SENSITIVE_RE.test(compact)) {
    throw invalid("상담·생활지도처럼 민감한 내용은 기억으로 저장하지 않습니다.");
  }
  if (maskSensitiveText(text).masked || PHONE_RE.test(compact)) {
    throw invalid("연락처·이메일·주민번호는 기억으로 저장하지 않습니다.");
  }
  const names = await (deps.findStudentNames || findStudentNames)(academyId);
  if (names.some((name) => compact.includes(name))) {
    throw invalid("학생 이름이 든 내용은 기억으로 저장하지 않습니다.");
  }
  return text;
};

const toKind = (kind) => (MEMORY_KINDS.includes(kind) ? kind : "context");

const project = (doc) => ({
  _id: String(doc._id),
  kind: doc.kind,
  content: doc.content,
  source: doc.source,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
  expiresAt: doc.expiresAt,
});

const validId = (id) => {
  if (!mongoose.Types.ObjectId.isValid(String(id || ""))) {
    throw new AlterError("NOT_FOUND", 404, "기억을 찾을 수 없습니다.");
  }
  return id;
};

// 보존 기한이 지난 기억은 TTL 인덱스가 곧 지운다. 그 사이에도 목록·개수에 넣지 않는다.
const liveOf = (userId) => ({ user: userId, expiresAt: { $gt: new Date() } });

export const listMemories = async ({ academyId, userId }) => {
  const docs = await AlterMemory(academyId).find(liveOf(userId)).sort({ createdAt: -1 }).lean();
  return docs.map(project);
};

export const countMemories = ({ academyId, userId }) =>
  AlterMemory(academyId).countDocuments(liveOf(userId));

/** 한도에 걸리면 저장 전에 알린다. 확인 카드를 만들기 전에도 쓴다. */
export const assertMemoryRoom = async ({ academyId, userId }) => {
  if ((await countMemories({ academyId, userId })) >= MEMORY_LIMITS.perUser) {
    throw new AlterError(
      "LIMIT_REACHED",
      409,
      `기억은 ${MEMORY_LIMITS.perUser}개까지입니다. 설정의 Alter 기억에서 정리해 주세요.`
    );
  }
};

export const createMemory = async (
  { academyId, user, schoolId, kind, content, source = "user", conversationId = "" },
  deps = {}
) => {
  const text = await checkMemoryContent({ academyId, content }, deps);
  await assertMemoryRoom({ academyId, userId: user._id });
  const now = new Date();
  const doc = await AlterMemory(academyId).create({
    user: user._id,
    school: schoolId || undefined,
    kind: toKind(kind),
    content: text,
    source: source === "confirmed" ? "confirmed" : "user",
    conversationId: String(conversationId || ""),
    expiresAt: auditExpiresAt(now),
  });
  return project(doc.toObject ? doc.toObject() : doc);
};

export const updateMemory = async ({ academyId, userId, id, content, kind }, deps = {}) => {
  const text = await checkMemoryContent({ academyId, content }, deps);
  // 종류를 보내지 않으면 그대로 둔다. 사람이 고친 기억은 직접 입력으로 표시한다.
  const set = { content: text, source: "user" };
  if (MEMORY_KINDS.includes(kind)) set.kind = kind;
  const doc = await AlterMemory(academyId).findOneAndUpdate(
    { _id: validId(id), user: userId },
    { $set: set },
    { new: true }
  );
  if (!doc) throw new AlterError("NOT_FOUND", 404, "기억을 찾을 수 없습니다.");
  return project(doc.toObject ? doc.toObject() : doc);
};

export const deleteMemory = async ({ academyId, userId, id }) => {
  const result = await AlterMemory(academyId).deleteOne({ _id: validId(id), user: userId });
  if (result.deletedCount !== 1) throw new AlterError("NOT_FOUND", 404, "기억을 찾을 수 없습니다.");
};

export const deleteAllMemories = async ({ academyId, userId }) => {
  const result = await AlterMemory(academyId).deleteMany({ user: userId });
  return result.deletedCount || 0;
};

/**
 * 프롬프트에 넣을 본인 기억. 선호를 먼저, 그다음 최근 맥락 순서로 MEMORY_LIMITS.prompt(2000자) 안에서 자른다.
 * 빈 문자열이면 넣지 않는다.
 */
export const memoryPromptNote = async ({ academyId, userId }) => {
  const docs = await AlterMemory(academyId)
    .find({ user: userId, expiresAt: { $gt: new Date() } })
    .sort({ createdAt: -1 })
    .limit(MEMORY_LIMITS.perUser)
    .lean();
  const ordered = [
    ...docs.filter((doc) => doc.kind === "preference"),
    ...docs.filter((doc) => doc.kind !== "preference"),
  ];
  const lines = [];
  let used = 0;
  for (const doc of ordered) {
    const line = `- ${neutralizeFences(doc.content)}`;
    if (used + line.length + 1 > MEMORY_LIMITS.prompt) continue;
    lines.push(line);
    used += line.length + 1;
  }
  return lines.join("\n");
};
