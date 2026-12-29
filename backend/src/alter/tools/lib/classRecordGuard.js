/**
 * 지난 수업 활동을 바탕으로 쓰는 교과 문서(수업 계획안 등)는 그 수업 기록을 먼저 본다.
 *
 * 2026-12-11 하루 평가 9번: "지난 시간엔 학교 주변 생태계 관찰 결과를 나눴어. 수업 계획안 써 줘"에
 * 기록을 한 번도 보지 않고 써서, 예상 답이 "○○ 장소에서 △△를 관찰했다" 같은 빈칸으로 남았다.
 * 처음에는 모델에게 get_course_evaluations(includeText)를 부르라고 돌려보냈는데(#570), 모델은 그 도구를
 * includeText 없이 불러 빈칸 수만 받고 "실제 사례를 반영했다"며 일반론으로 썼다(같은 날 재측정).
 * 도구 인자를 모델이 고르게 두지 않고, 기록은 코드가 직접 읽어 학생 이름을 뺀 채 건넨다.
 * 한 턴에 한 번만 돌려보내므로 기록이 없거나 읽지 못해도 막히지 않는다.
 */

import { readLine } from "../../core/sayLine.js";
import { contractFor, recordKeywords } from "../../core/docContracts.js";
import { maskSensitiveText } from "../../core/safety.js";
import { loadCourseEvaluations } from "./courseEvaluations.js";

// 이번 수업 전에 학생들이 한 활동을 가리키는 말.
const PRIOR_CLASS =
  /(지난|저번|앞|이전|전)\s*(시간|수업|차시|주\s*수업)[^.?!\n]{0,40}(결과|발표|관찰|조사|활동|실험|토의|토론|과제|보고서|나눴|했|만들)/;

// 교사가 학생을 판단해 쓴 칸. 활동 내용이 아니라 평가 문장이라 수업 자료 근거로 넘기지 않는다.
const JUDGMENT_LABEL = /세부\s*능력|세특|종합\s*의견|행동\s*특성|특기\s*사항/;
const RECORD_LIMIT = 10;

export const CLASS_RECORD_FIRST =
  "이 문서는 지난 수업에서 학생들이 한 활동을 바탕으로 합니다. 먼저 get_course_evaluations에 그 수업 이름(course)과 includeText: true를 넣어 수업 기록을 읽으세요. 학생들이 실제로 관찰·조사한 내용(대상·장소·사례·자주 나온 어려움)을 학생 이름 없이 묶어 계획안의 예시·발문·예상 답에 넣고 write_document를 다시 부르세요. 관련 기록이 없으면 그대로 다시 부르면 됩니다.";

const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/** 말에 이름이 들어 있는 수업. 여럿이면 가장 긴 이름("과학"보다 "2학년 과학"). 내 수업이 하나뿐이면 그것. */
export const courseInMessage = (titles = [], message = "") => {
  const said = squash(message);
  const hits = titles.filter((title) => squash(title) && said.includes(squash(title)));
  if (hits.length) return [...hits].sort((a, b) => squash(b).length - squash(a).length)[0];
  return titles.length === 1 ? titles[0] : "";
};

/** 기록 안의 학생 이름(전체와 성을 뺀 이름)을 지운다. 수업 자료에는 학생 이름이 나가지 않는다. */
export const withoutNames = (text, names = []) => {
  let out = String(text || "");
  const forms = new Set();
  for (const name of names) {
    const full = String(name || "").trim();
    if (full.length >= 2) forms.add(full);
    if (/^[가-힣]{3,4}$/.test(full)) forms.add(full.slice(1));
  }
  for (const form of [...forms].sort((a, b) => b.length - a.length)) {
    out = out.split(form).join("한 학생");
  }
  return out;
};

/** 학생 이름을 뺀 활동 기록 줄들. 판단 칸은 빼고 같은 글은 한 번만. */
export const recordLines = (students = []) => {
  const names = students.map((row) => row?.name).filter(Boolean);
  const seen = new Set();
  const lines = [];
  for (const row of students) {
    for (const [label, value] of Object.entries(row?.values || {})) {
      if (JUDGMENT_LABEL.test(label)) continue;
      const text = maskSensitiveText(withoutNames(value, names)).text.replace(/\s+/g, " ").trim();
      if (!text || seen.has(text)) continue;
      seen.add(text);
      lines.push(`- (${label}) ${text}`);
      if (lines.length >= RECORD_LIMIT) return lines;
    }
  }
  return lines;
};

/** 말에 나온 내 수업의 활동 기록을 읽는다. 못 찾거나 읽지 못하면 null. */
const readClassRecords = async (ctx, message) => {
  const schoolId = ctx.school?._id;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const userId = ctx.user?._id;
  if (!ctx.academyId || !schoolId || !seasonId || !userId) return null;
  const load = ctx.loadCourseEvaluations || loadCourseEvaluations;
  const base = { academyId: ctx.academyId, schoolId, seasonId, userId };
  const mine = await load({ ...base });
  const title = courseInMessage((mine?.courses || []).map((row) => row.classTitle), message);
  if (!title) return null;
  const found = await load({ ...base, course: title, includeText: true });
  if (!found?.detail) return null;
  const lines = recordLines(found.students || []);
  return lines.length ? { title, lines } : null;
};

/** 돌려보낼 때는 도구 결과를, 아니면 null을 준다. */
export const classRecordFirst = async (ctx = {}, { title = "" } = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.courseTextRead || facts.classRecordRedirected) return null;
  const message = String(ctx.userMessage ?? ctx.message ?? "");
  if (!PRIOR_CLASS.test(message)) return null;
  if (!contractFor({ title, request: message })?.knowledge) return null;
  facts.classRecordRedirected = true;
  // 학교 정보가 없는 곳(단위 시험 등)에서는 예전처럼 모델에게 읽으라고 돌려보낸다.
  if (!ctx.academyId) {
    return { summary: CLASS_RECORD_FIRST, error: CLASS_RECORD_FIRST, redo: true, display: "지난 수업 기록을 먼저 읽는 중" };
  }
  let records = null;
  try {
    records = await readClassRecords(ctx, message);
  } catch {
    records = null;
  }
  // 기록이 없으면 그대로 쓰게 둔다. 모델에게 다시 찾으라고 해도 같은 빈 결과뿐이다.
  if (!records) return null;
  facts.courseTextRead = true;
  // 초안 검토가 이 기록을 썼는지 본다(core/docContracts unusedRecords).
  facts.classRecords = records.lines;
  const summary = [
    `「${records.title}」 지난 수업 기록 ${records.lines.length}건(학생 이름은 뺐습니다):`,
    ...records.lines,
    ...(recordKeywords(records.lines).length
      ? [`기록에 나온 장소·대상: ${recordKeywords(records.lines).join(", ")}. 도입 자료와 예상 답에 이 낱말을 그대로 써서 지난 시간 관찰을 떠올리게 하세요.`]
      : []),
    "이 기록에 실제로 나온 대상·장소·사례·어려움을 수업 계획안의 도입 자료, 발문, 예상 답, 예시에 구체적으로 넣어 write_document를 다시 부르세요. 기록에 없는 관찰은 지어내지 말고, 학생 이름은 쓰지 않습니다.",
  ].join("\n");
  return { summary, error: summary, redo: true, display: readLine(`지난 수업 기록 ${records.lines.length}건 읽음`, "read.classRecords", { n: records.lines.length }) };
};
