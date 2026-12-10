import { isFormFileKey } from "../_s3/formMulter.js";

/**
 * 서명·손그림·위치 응답값 검사·정리.
 * 브라우저가 보낸 값을 믿지 않고, 저장할 모양만 남긴다.
 *  - signature / drawing: 이 아카데미의 양식 첨부 PNG 한 장 ({ originalName, key, mimeType, size, signedAt? })
 *  - location: { lat, lng, label? } (범위 안의 수, 장소 이름 100자)
 */

export const SPECIAL_ANSWER_TYPES = new Set(["signature", "drawing", "location"]);

const LABEL_MAX = 100;
const NAME_MAX = 200;

const isPlainObject = (v) =>
  !!v && typeof v === "object" && !Array.isArray(v);

/**
 * @param {string} type
 * @param {unknown} value
 * @param {string} academyId
 * @returns {{ ok: true, value: object|null } | { ok: false, message: string }}
 */
export const normalizeSpecialAnswer = (type, value, academyId) => {
  if (value === undefined || value === null || value === "") {
    return { ok: true, value: null };
  }
  if (!isPlainObject(value)) {
    return { ok: false, message: "응답 형식이 올바르지 않습니다." };
  }

  if (type === "signature" || type === "drawing") {
    const key = typeof value.key === "string" ? value.key : "";
    if (
      !key ||
      key.includes("..") ||
      !key.startsWith(`${academyId}/`) ||
      !isFormFileKey(key)
    ) {
      return { ok: false, message: "이미지 파일이 올바르지 않습니다." };
    }
    const mimeType = String(value.mimeType || "image/png").toLowerCase();
    if (!mimeType.startsWith("image/")) {
      return { ok: false, message: "이미지 파일이 올바르지 않습니다." };
    }
    const out = {
      originalName:
        String(value.originalName || "").slice(0, NAME_MAX) ||
        (type === "signature" ? "서명.png" : "그림.png"),
      key,
      mimeType,
    };
    if (typeof value.size === "number" && Number.isFinite(value.size)) {
      out.size = value.size;
    }
    if (type === "signature") {
      const signedAt = new Date(value.signedAt);
      out.signedAt = Number.isNaN(signedAt.getTime())
        ? new Date().toISOString()
        : signedAt.toISOString();
    }
    return { ok: true, value: out };
  }

  if (type === "location") {
    const { lat, lng } = value;
    if (
      typeof lat !== "number" ||
      typeof lng !== "number" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      Math.abs(lat) > 90 ||
      Math.abs(lng) > 180
    ) {
      return { ok: false, message: "위치 좌표가 올바르지 않습니다." };
    }
    const out = { lat, lng };
    const label = String(value.label ?? "").trim().slice(0, LABEL_MAX);
    if (label) out.label = label;
    return { ok: true, value: out };
  }

  return { ok: true, value };
};

/**
 * 요청 data 안의 서명·손그림·위치 값을 제자리에서 정리한다.
 * @param {Array<{_id:any,type:string,label?:string}>} fields
 * @param {Record<string, unknown>|undefined} data
 * @param {string} academyId
 * @returns {string|null} 오류 메시지 (없으면 null)
 */
export const sanitizeSpecialAnswers = (fields, data, academyId) => {
  if (!isPlainObject(data)) return null;
  for (const field of fields || []) {
    if (!SPECIAL_ANSWER_TYPES.has(field?.type)) continue;
    const key = String(field._id);
    if (!(key in data)) continue;
    const result = normalizeSpecialAnswer(field.type, data[key], academyId);
    if (!result.ok) {
      return field.label ? `${field.label}: ${result.message}` : result.message;
    }
    data[key] = result.value;
  }
  return null;
};
