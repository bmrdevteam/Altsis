/**
 * 외부 MCP 서버가 알려 준 도구 목록과, 소유자가 고른 허용(#880 Q1).
 * - 도구마다 학교 밖으로 보낼 수 있는 인자(필드)를 소유자가 고른다. 고르지 않은 인자는 보내지 않는다(기본 차단).
 * - 학생 이름·연락처·생일·성적·평가·기록처럼 보이는 인자는 허용 목록에 넣을 수 없다.
 * - 외부 쓰기(메일 보내기 등)는 아직 열지 않는다. 열 때는 확인 카드에 받는 곳과 보내는 내용 전체를 보여 주고,
 *   학원 단위 스위치(EXTERNAL_WRITE.academyFlag)가 켜진 학원에서만 연다(#880 Q2, 지금은 자리만 둔다).
 */
import crypto from "crypto";
import { AlterError } from "../alter/core/errors.js";

const TOOL_NAME_RE = /^[a-zA-Z0-9_.\-/]{1,64}$/;
/** 프롬프트와 허용 목록에 넣을 수 있는 인자 이름. */
export const FIELD_KEY_RE = /^[a-zA-Z0-9_]{1,32}$/;
const FIELDS_PER_TOOL = 30;

/** 외부 쓰기 자리(#880 Q2). 켜는 코드는 아직 없다. 읽기 전용 도구만 허용한다. */
export const EXTERNAL_WRITE = Object.freeze({
  enabled: false,
  academyFlag: "alterExternalWriteEnabled",
  card: Object.freeze(["recipient", "fullContent"]),
});

const SENSITIVE_WORDS = new Set([
  "student", "students", "pupil", "pupils", "learner", "learners", "child", "children", "kid", "kids",
  "parent", "parents", "guardian", "guardians",
  "phone", "mobile", "tel", "telephone", "cell", "email", "mail", "address", "contact", "contacts",
  "birth", "birthday", "birthdate", "dob", "ssn", "rrn", "resident",
  "grade", "grades", "score", "scores", "gpa", "transcript", "evaluation", "evaluations", "eval",
  "assessment", "assessments", "record", "records",
  "fullname", "firstname", "lastname", "surname", "realname", "username", "nickname",
]);
const PERSON_WORDS = new Set(["user", "person", "member", "first", "last", "full", "given", "family", "real", "nick"]);

const wordsOf = (key) =>
  String(key || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .split(/[_\-\s]+/)
    .filter(Boolean);

/** 학생 이름·연락처·평가처럼 보이는 인자 이름인가. 이런 인자는 학교 밖으로 보내지 않는다. */
export const sensitiveField = (key) => {
  const words = wordsOf(key);
  if (words.some((word) => SENSITIVE_WORDS.has(word))) return true;
  if (!words.includes("name") && !words.includes("names")) return false;
  return words.length === 1 || words.some((word) => PERSON_WORDS.has(word));
};

const oneLine = (value, max) =>
  String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/** 도구 인자 스키마의 최상위 인자 이름(이상한 이름은 뺀다). */
export const fieldsOf = (tool) =>
  Object.keys(tool?.inputSchema?.properties || {})
    .filter((key) => FIELD_KEY_RE.test(key))
    .slice(0, FIELDS_PER_TOOL);

/** 소유자가 허용했고 지금 스키마에도 있는 인자. */
export const allowedFieldsOf = (tool) => {
  const known = new Set(fieldsOf(tool));
  return (Array.isArray(tool?.allowedFields) ? tool.allowedFields : []).filter(
    (key) => known.has(key) && !sensitiveField(key)
  );
};

const requiredOf = (tool) =>
  (Array.isArray(tool?.inputSchema?.required) ? tool.inputSchema.required : []).map(String).filter((key) => FIELD_KEY_RE.test(key));

/** 설정 화면에 보낼 도구. 인자마다 보낼 수 있는지와 필수인지 함께 준다. */
export const publicTool = (tool) => {
  const required = new Set(requiredOf(tool));
  const allowed = new Set(allowedFieldsOf(tool));
  return {
    name: tool.name,
    title: tool.title || "",
    description: tool.description || "",
    readOnlyHint: tool.readOnlyHint === true,
    allowed: tool.allowed === true,
    fields: fieldsOf(tool).map((key) => ({
      key,
      required: required.has(key),
      sensitive: sensitiveField(key),
      allowed: allowed.has(key),
    })),
  };
};

/** 설명과 인자 모양의 지문. 바뀌면 소유자가 다시 허용해야 한다. */
const fingerprintOf = (tool) =>
  crypto
    .createHash("sha256")
    .update(JSON.stringify([tool.title || "", tool.description || "", tool.inputSchema || {}, tool.readOnlyHint === true]))
    .digest("hex");

/** tools/list 결과를 저장할 모양으로. 이전 허용은 지문이 그대로일 때만 남긴다. */
export const toolsFromList = (result, previous = [], limit = 50) => {
  const before = new Map(previous.map((tool) => [tool.name, tool]));
  const list = Array.isArray(result?.tools) ? result.tools : [];
  return list
    .filter((tool) => TOOL_NAME_RE.test(String(tool?.name || "")))
    .slice(0, limit)
    .map((tool) => {
      const row = {
        name: String(tool.name),
        title: oneLine(tool.title || tool.annotations?.title, 80),
        description: oneLine(tool.description, 300),
        readOnlyHint: tool.annotations?.readOnlyHint === true,
        inputSchema: tool.inputSchema && typeof tool.inputSchema === "object" ? tool.inputSchema : {},
      };
      row.fingerprint = fingerprintOf(row);
      // 다시 받아도 이름·설명·인자·읽기 전용 표시가 그대로인 도구만 허용과 허용 인자를 유지한다.
      // 바뀐 도구와 새 도구는 꺼진 채로, 보낼 인자 없이 온다.
      const old = before.get(row.name);
      const same = Boolean(old) && old.fingerprint === row.fingerprint;
      row.allowed = row.readOnlyHint && same && old.allowed === true;
      row.allowedFields = same ? allowedFieldsOf({ ...row, allowedFields: old.allowedFields }) : [];
      return row;
    });
};

const invalid = (message) => new AlterError("INVALID_INPUT", 400, message);

/**
 * 소유자가 고른 허용 도구와 허용 인자를 도구 목록에 반영한다.
 * @param {object[]} tools 저장된 도구 목록
 * @param {{ allowedTools?: string[], allowedFields?: Record<string, string[]> }} choice
 */
export const applyToolChoices = (tools = [], { allowedTools, allowedFields } = {}) => {
  let next = tools.map((tool) => ({ ...tool }));
  if (Array.isArray(allowedTools)) {
    const allow = new Set(allowedTools.map(String));
    // 서버가 읽기 전용(readOnlyHint)이라고 밝힌 도구만 허용한다. Alter는 확인 카드 없이 부르기 때문이다(EXTERNAL_WRITE).
    const refused = next.filter((tool) => allow.has(tool.name) && tool.readOnlyHint !== true);
    if (refused.length) {
      throw invalid(`읽기 전용이라고 밝히지 않은 도구는 허용할 수 없습니다: ${refused.map((tool) => tool.name).join(", ")}`);
    }
    next = next.map((tool) => ({ ...tool, allowed: allow.has(tool.name) }));
  }
  if (allowedFields && typeof allowedFields === "object" && !Array.isArray(allowedFields)) {
    const byName = new Map(next.map((tool) => [tool.name, tool]));
    for (const [name, keys] of Object.entries(allowedFields)) {
      const tool = byName.get(name);
      if (!tool) throw invalid(`없는 도구입니다: ${String(name).slice(0, 64)}`);
      if (!Array.isArray(keys)) throw invalid("허용 인자는 이름 목록이어야 합니다.");
      const known = new Set(fieldsOf(tool));
      const want = [...new Set(keys.map(String))];
      const unknown = want.filter((key) => !known.has(key));
      if (unknown.length) throw invalid(`${tool.name}에 없는 인자입니다: ${unknown.join(", ").slice(0, 200)}`);
      const sensitive = want.filter(sensitiveField);
      if (sensitive.length) {
        throw invalid(`학생 이름·연락처·평가처럼 보이는 인자는 학교 밖으로 보낼 수 없습니다: ${sensitive.join(", ")}`);
      }
      tool.allowedFields = want;
    }
  }
  return next;
};

/** 프롬프트 목록에 넣을 인자 이름: 소유자가 허용한 인자만. */
export const catalogParams = (tool) => allowedFieldsOf(tool).slice(0, 8);

/**
 * 보내려는 인자가 모두 허용 인자인지 본다. 아니면 보내지 않는다(고친 뒤 다시 부르게 이름을 알려 준다).
 * @returns {AlterError|null}
 */
export const unsentFields = (tool, args = {}) => {
  const allowed = allowedFieldsOf(tool);
  const extra = Object.keys(args || {}).filter((key) => !allowed.includes(key));
  if (!extra.length) return null;
  const list = allowed.length ? allowed.join(", ") : "없음(인자 없이만 부를 수 있음)";
  return new AlterError(
    "MCP_FIELD_NOT_ALLOWED",
    400,
    `학원이 이 외부 도구에 보내도록 허용한 인자는 ${list}입니다. 허용하지 않은 인자(${extra.join(", ").slice(0, 200)})는 학교 밖으로 보내지 않았습니다.`
  );
};
