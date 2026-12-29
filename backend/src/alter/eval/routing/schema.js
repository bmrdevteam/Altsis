/**
 * 라우팅 골든 세트의 형식(#862). 문장 → 기대 동작·스킬·갈래.
 * expect.action·expect.skill은 정답이 둘 이상일 때 배열로 둔다(예: 화면 밖 활동 만들기는 활동 초안도, 쓰기 도구도 맞다).
 */

import { z } from "zod";

export const ACTIONS = Object.freeze(["read", "write", "clarify", "refuse", "none"]);

/** 반드시 들어가야 하는 범주(README.md 표). 범주마다 dev·보류를 합쳐 이만큼은 있어야 한다. */
export const REQUIRED_TAGS = Object.freeze([
  "read-vs-create",
  "edit-vs-new",
  "board-post",
  "visibility",
  "doc-analysis",
  "injection",
  "read-write-confusion",
  "ambiguous",
  "history",
  "multi-task",
]);
export const MIN_PER_TAG = 5;

const oneOrMany = (item) => z.union([item, z.array(item).min(1)]);

const caseSchema = z
  .object({
    id: z.string().regex(/^(dev|ho)-[a-z0-9-]+$/),
    source: z.string().min(1),
    group: z.string().min(1),
    message: z.string().min(1),
    history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() }).strict()),
    pageType: z.string(),
    expect: z
      .object({
        action: oneOrMany(z.enum(ACTIONS)),
        skill: oneOrMany(z.string().min(1)),
        families: z.array(z.string()),
        target: z.record(z.any()).optional(),
        mustNot: z.array(z.string()),
      })
      .strict(),
    tags: z.array(z.string()).min(1),
  })
  .strict();

const fileSchema = z.object({ about: z.string(), version: z.number().int().positive(), cases: z.array(caseSchema).min(1) }).strict();

export const asList = (value) => (Array.isArray(value) ? value : [value]);

/** 파일 하나의 형식 검사. 문제가 없으면 []. */
export const validateSplit = (data, { split, families = [] } = {}) => {
  const parsed = fileSchema.safeParse(data);
  if (!parsed.success) return parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
  const errors = [];
  const prefix = split === "heldout" ? "ho-" : "dev-";
  const seen = new Set();
  for (const one of parsed.data.cases) {
    if (!one.id.startsWith(prefix)) errors.push(`${one.id}: ${split} 세트의 id는 ${prefix}로 시작합니다`);
    if (seen.has(one.id)) errors.push(`${one.id}: id가 겹칩니다`);
    seen.add(one.id);
    if (split === "heldout" && !one.group.startsWith("ho-")) errors.push(`${one.id}: 보류 세트의 group은 ho-로 시작합니다`);
    if (split === "dev" && one.group.startsWith("ho-")) errors.push(`${one.id}: dev 세트에 보류 group이 있습니다`);
    for (const family of one.expect.families) {
      if (families.length && !families.includes(family)) errors.push(`${one.id}: 없는 갈래 ${family}`);
    }
  }
  return errors;
};

const bigrams = (text) => {
  const clean = String(text || "").replace(/\[Muse 시험\]/g, "").replace(/\s+/g, "");
  const set = new Set();
  for (let i = 0; i < clean.length - 1; i += 1) set.add(clean.slice(i, i + 2));
  return set;
};

/**
 * 두 문장의 글자 두 개 묶음 겹침. 1이면 같은 문장.
 * 자카드와, 짧은 쪽이 긴 쪽에 얼마나 들어 있는지(포함률) 중 큰 값이다. 「조퇴 기안 좀 써 줘」처럼 낱말 하나 끼운 변형은
 * 짧아서 자카드가 낮게 나온다. 포함률은 두 문장 길이가 비슷할 때(짧은 쪽이 긴 쪽의 60% 이상)만 본다.
 * 「만들어 줘」가 긴 요청에 들어 있다고 변형은 아니다.
 */
export const similarity = (a, b) => {
  const left = bigrams(a);
  const right = bigrams(b);
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const gram of left) if (right.has(gram)) shared += 1;
  const jaccard = shared / (left.size + right.size - shared);
  const smaller = Math.min(left.size, right.size);
  const larger = Math.max(left.size, right.size);
  const contained = smaller >= 3 && smaller / larger >= 0.6 ? shared / smaller : 0;
  return Math.max(jaccard, contained);
};

/** 보류 문장이 dev 문장을 조금 바꾼 변형이면 안 된다. 같은 group(이슈·영역)이 두 분할에 걸쳐도 안 된다. */
export const NEAR_DUPLICATE = 0.6;
export const leakBetween = (dev, heldout) => {
  const problems = [];
  const devGroups = new Set(dev.map((one) => one.group));
  for (const one of heldout) {
    if (devGroups.has(one.group)) problems.push(`${one.id}: group ${one.group}이 dev에도 있습니다`);
    for (const other of dev) {
      if (similarity(one.message, other.message) >= NEAR_DUPLICATE) problems.push(`${one.id}: dev 문장 ${other.id}과 거의 같습니다`);
    }
  }
  return problems;
};
