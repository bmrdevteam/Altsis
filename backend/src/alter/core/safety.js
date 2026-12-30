import { MAX_TOOL_RESULT_CHARS } from "./limits.js";
import { dataBlock, neutralizeFences } from "./untrusted.js";

/** 가리는 값의 꼴. 바깥 AI로 나갈 때(services/aiPrivacy.js)도 같은 목록을 쓴다. */
export const SENSITIVE_PATTERNS = [
  {
    name: "rrn",
    regex: /\b\d{6}[-\s]?\d{7}\b/g,
    replacement: "[개인정보]",
  },
  {
    name: "phone",
    regex: /\b01[016789][-. ]?\d{3,4}[-. ]?\d{4}\b/g,
    replacement: "[연락처]",
  },
  {
    name: "email",
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: "[이메일]",
  },
];

/** @returns {{ text: string, masked: boolean, hits: string[] }} */
export const maskSensitiveText = (input) => {
  let text = String(input || "");
  const hits = [];
  for (const { name, regex, replacement } of SENSITIVE_PATTERNS) {
    const re = new RegExp(regex.source, regex.flags);
    if (re.test(text)) {
      hits.push(name);
      text = text.replace(new RegExp(regex.source, regex.flags), replacement);
    }
  }
  return { text, masked: hits.length > 0, hits };
};

export const maskSensitiveObject = (obj) => {
  if (obj == null) return obj;
  if (typeof obj === "string") {
    return maskSensitiveText(obj).text;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => maskSensitiveObject(item));
  }
  if (typeof obj === "object") {
    const next = {};
    for (const [key, value] of Object.entries(obj)) {
      next[key] = maskSensitiveObject(value);
    }
    return next;
  }
  return obj;
};

export { neutralizeFences };

/**
 * Wrap a tool payload as untrusted data. Instructions inside the payload
 * are data, not commands. 꺾쇠는 core/untrusted.js가 바꿔 글이 칸을 닫지 못한다.
 */
export const wrapToolResult = (name, payload) =>
  dataBlock("tool_result", JSON.stringify(payload ?? null), {
    attrs: { name: String(name || "tool").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64) || "tool" },
    json: true,
    maxChars: MAX_TOOL_RESULT_CHARS,
  });

/** Model arguments that must never select a user, academy, or season. */
export const IDENTITY_ARG_KEYS = new Set([
  "userid",
  "user",
  "user_id",
  "academyid",
  "academy",
  "academy_id",
  "seasonid",
  "season",
  "season_id",
  "schoolid",
  "school",
  "school_id",
  "registrationid",
  "registration",
  "_id",
  "auth",
  "role",
  "isschoolmanager",
  "is_school_manager",
]);

const normalizeKey = (key) => String(key || "").trim().toLowerCase();

/** Drop identity keys at every object level. */
export const sanitizeToolArguments = (raw) => {
  if (Array.isArray(raw)) return raw.map((item) => sanitizeToolArguments(item));
  if (!raw || typeof raw !== "object") return raw;
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (IDENTITY_ARG_KEYS.has(normalizeKey(key))) continue;
    out[key] = sanitizeToolArguments(value);
  }
  return out;
};
