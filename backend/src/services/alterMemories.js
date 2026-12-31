/**
 * Alter 기억: 사용자가 명시적으로 저장한 선호와 맥락.
 * 저장 경로는 설정 화면 직접 입력과, 대화에서 확인 카드를 누른 경우 두 가지뿐이다.
 * 본인 것만 읽고 고치고 지운다. 학생 이름, 상담·생활지도, 연락처는 저장하지 않는다.
 */

import mongoose from "mongoose";
import { auditExpiresAt } from "../alter/core/auditRetention.js";
import { AlterError } from "../alter/core/errors.js";
import { maskSensitiveText, neutralizeFences } from "../alter/core/safety.js";
import { quoteWith } from "../alter/core/particle.js";
import { AlterMemory, Registration, Season } from "../models/index.js";
import { isOwnerOrAnySchoolManager } from "../utils/schoolManager.js";

export const MEMORY_LIMITS = Object.freeze({ perUser: 50, content: 500, prompt: 2000 });
export const MEMORY_KINDS = Object.freeze(["preference", "context"]);

/** 상담·생활지도와 민감한 학생 사정. 기억으로 남기지 않는다. */
const SENSITIVE_RE =
  /(상담(?!\s*(?:주간|기간|일정|시간표))|생활지도(?!부(?:서|장|교사|업무|회의|일정|소속|를|는|의|에))|징계|학교\s*폭력|학폭|가정\s*사|가정\s*형편|병력|(?<!학습\s*)진단(?!\s*평가)|투약|자해|학대|선도)/; // 「진단평가」·「학습 진단」·「상담 주간」·「생활지도부 회의」는 학교 일정·업무 말(#2650). 띄어쓰기를 없앤 글로 본다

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

/**
 * 비밀번호·접근 키 같은 비밀 값. 기억은 매 턴 프롬프트에 실려 AI 제공자에게 나가므로 저장하지 않는다.
 * 잘 알려진 키 모양과, "비밀번호는 …", "API 키: …"처럼 이름 뒤에 값을 바로 적은 문장을 본다.
 * "비밀번호는 매달 바꾼다" 같은 설명(값 자리에 한글)은 막지 않는다.
 */
const KEY_SHAPE_RE =
  /(sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16}|altsis_mcp_[\w.-]{8,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,})/;
const PASSWORD_WORD = "(?:비밀\\s*번호|비번|패스워드|암호|password|passwd|pwd)";
const KEY_WORD = "(?:api\\s*key|api\\s*키|access\\s*token|secret|시크릿|토큰|인증\\s*키|접근\\s*키)";
const ASSIGN = "\\s*(?:는|은|:|=)\\s*[\"'“‘]?";
const PASSWORD_ASSIGN_RE = new RegExp(`${PASSWORD_WORD}${ASSIGN}[\\x21-\\x7E]{4,}`, "i");
/** 표시 없이 "비밀번호 Abc123!"처럼 글자와 숫자·기호가 섞인 값이 뒤따르는 경우. */
const PASSWORD_VALUE_RE = new RegExp(
  `${PASSWORD_WORD}\\s*["'“‘]?(?=[\\x21-\\x7E]*[A-Za-z])(?=[\\x21-\\x7E]*[\\d!@#$%^&*])[\\x21-\\x7E]{4,}`,
  "i"
);
const KEY_ASSIGN_RE = new RegExp(`${KEY_WORD}${ASSIGN}[\\x21-\\x7E]{8,}`, "i");

export const looksLikeSecret = (text) =>
  [KEY_SHAPE_RE, PASSWORD_ASSIGN_RE, PASSWORD_VALUE_RE, KEY_ASSIGN_RE].some((re) => re.test(text));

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
  if (isOwnerOrAnySchoolManager(user)) return;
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
  const sensitive = compact.match(SENSITIVE_RE);
  if (sensitive) {
    throw invalid(`${quoteWith(sensitive[0], "이/가")} 들어간 상담·생활지도 같은 민감한 내용은 기억으로 저장하지 않습니다.`); // 어느 말인지 밝힌다(#2650)
  }
  if (looksLikeSecret(text)) {
    throw invalid("비밀번호·API 키 같은 비밀 값은 기억으로 저장하지 않습니다.");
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

/** 개인 기억만. 학교 맥락(kind school, #878)은 쓴 사람의 것이 아니라 학교 것이라 여기서 다루지 않는다. */
const PERSONAL = { kind: { $ne: "school" } };

// 보존 기한이 지난 기억은 TTL 인덱스가 곧 지운다. 그 사이에도 목록·개수에 넣지 않는다.
const liveOf = (userId) => ({ user: userId, ...PERSONAL, expiresAt: { $gt: new Date() } });

export const listMemories = async ({ academyId, userId }) => {
  const docs = await AlterMemory(academyId).find(liveOf(userId)).sort({ createdAt: -1 }).lean();
  return docs.map(project);
};

export const countMemories = ({ academyId, userId }) =>
  AlterMemory(academyId).countDocuments(liveOf(userId));

/** 같은 기억인지 볼 때 쓰는 열쇠. 띄어쓰기, 대소문자, 끝의 문장부호는 무시한다. */
const duplicateKey = (text) =>
  normalizeMemoryText(text)
    .replace(/\s+/g, "")
    .toLowerCase()
    .replace(/[.!?。…~]+$/u, "");

/** 같은 내용이 이미 있으면 저장 전에 알린다. 고칠 때는 고치는 기억 자신을 뺀다. */
export const assertMemoryNotDuplicate = async ({ academyId, userId, content, exceptId }) => {
  const key = duplicateKey(content);
  const docs = await AlterMemory(academyId).find(liveOf(userId), { content: 1 }).lean();
  const skip = String(exceptId || "");
  if (docs.some((doc) => String(doc._id) !== skip && duplicateKey(doc.content) === key)) {
    throw new AlterError("MEMORY_DUPLICATE", 409, "같은 내용의 기억이 이미 있습니다.");
  }
};

/** 한도에 걸리면 저장 전에 알린다. 확인 카드를 만들기 전에도 쓴다. */
export const assertMemoryRoom = async ({ academyId, userId }) => {
  if ((await countMemories({ academyId, userId })) >= MEMORY_LIMITS.perUser) {
    throw new AlterError(
      "LIMIT_REACHED",
      409,
      `기억은 ${MEMORY_LIMITS.perUser}개까지입니다. 설정의 「Alter › 기억」에서 정리해 주세요.`
    );
  }
};

export const createMemory = async (
  { academyId, user, schoolId, kind, content, source = "user", conversationId = "" },
  deps = {}
) => {
  const text = await checkMemoryContent({ academyId, content }, deps);
  await assertMemoryNotDuplicate({ academyId, userId: user._id, content: text });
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
  validId(id);
  await assertMemoryNotDuplicate({ academyId, userId, content: text, exceptId: id });
  // 종류를 보내지 않으면 그대로 둔다. 사람이 고친 기억은 직접 입력으로 표시한다.
  const set = { content: text, source: "user" };
  if (MEMORY_KINDS.includes(kind)) set.kind = kind;
  const doc = await AlterMemory(academyId).findOneAndUpdate(
    { _id: id, user: userId, ...PERSONAL },
    { $set: set },
    { new: true }
  );
  if (!doc) throw new AlterError("NOT_FOUND", 404, "기억을 찾을 수 없습니다.");
  return project(doc.toObject ? doc.toObject() : doc);
};

export const deleteMemory = async ({ academyId, userId, id }) => {
  const result = await AlterMemory(academyId).deleteOne({ _id: validId(id), user: userId, ...PERSONAL });
  if (result.deletedCount !== 1) throw new AlterError("NOT_FOUND", 404, "기억을 찾을 수 없습니다.");
};

export const deleteAllMemories = async ({ academyId, userId }) => {
  const result = await AlterMemory(academyId).deleteMany({ user: userId, ...PERSONAL });
  return result.deletedCount || 0;
};

/**
 * 프롬프트에 넣을 본인 기억. 선호를 먼저, 그다음 최근 맥락 순서로 MEMORY_LIMITS.prompt(2000자) 안에서 자른다.
 * 빈 문자열이면 넣지 않는다.
 */
export const memoryPromptNote = async ({ academyId, userId }) => {
  const docs = await AlterMemory(academyId)
    .find(liveOf(userId))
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
