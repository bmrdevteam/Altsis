/**
 * 템플릿 본문의 지문. 「넣은 뒤 고치지 않은 기본 템플릿인가」를 가린다(services/templateDefaults.js).
 * 받을 때마다 새로 붙는 번호와 빈 값, 칸의 순서는 보지 않는다 — 저장소의 파일과 그 파일로 넣은 템플릿의 지문이 같다.
 * 저장소의 스크립트(scripts/lib/templateSeeds/past.js)도 쓰므로 DB와 변환기에 기대지 않는다.
 */
import crypto from "crypto";

/** 넣을 때 새로 붙는 번호들. `fieldId`는 조건부 표시가 가리키는 칸이다 */
const NEW_EACH_TIME = new Set(["_id", "id", "fieldId", "optionId"]);

const isEmpty = (value) => value === undefined || value === null || value === "" || (typeof value === "object" && Object.keys(value).length === 0);

/** 출력 양식의 글이 가리키는 칸 번호(utils/activityOutput.js) */
const OUTPUT_IDS = /(data-output=")([a-z]+):[^":]+|(data-output-approval=")[^"]+/g;

/** 자동 계산과 이어 쓰기가 가리키는 칸 번호: 넣으면 UUID, 저장소의 파일에는 f1 */
const FIELD_ID = /^(f\d+|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

const bare = (value) => {
  if (typeof value === "string" && FIELD_ID.test(value)) return "*";
  if (typeof value === "string") return value.includes("data-output") ? value.replace(OUTPUT_IDS, (_all, head, kind, approval) => (approval ? approval : `${head}${kind}`)) : value;
  if (Array.isArray(value)) return value.map(bare);
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.keys(value)
      .filter((key) => !NEW_EACH_TIME.has(key))
      .sort()
      .map((key) => [key, bare(value[key])])
      .filter(([, inner]) => !isEmpty(inner))
  );
};

/** @param {unknown} payload @returns {string} */
export const templatePrint = (payload) => crypto.createHash("sha256").update(JSON.stringify(bare(JSON.parse(JSON.stringify(payload ?? null))))).digest("hex").slice(0, 16);

/** 같은 템플릿으로 보는 열쇠: 종류·언어·이름 */
export const templateKey = ({ kind, locale, title }) => `${kind}|${locale || "ko"}|${title}`;
