/**
 * Read-only credit-rule lookup from the school library the teacher can see.
 */

import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { AiLibraryItem } from "../../../models/index.js";
import { visibleListFilter } from "../../../services/aiLibraryAcl.js";
import { logger } from "../../../log/logger.js";
import { resolveAlterContext } from "../../policy/access.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { clip, compact } from "../lib/compact.js";
import { creditRuleLines, libraryFilter, libraryQueryTokens, libraryRelevant, rankLibraryHits } from "../lib/libraryRetrieval.js";
import { stated, withMustSay } from "../../core/counts.js";

const denied = () => ({
  summary: "권한이 없습니다.",
  error: "권한이 없습니다.",
  hits: [],
});

// 규정다운 줄(졸업·이수·필수·선택·최소). 학점 숫자만 든 시간표 줄 같은 것은 사실로 내지 않는다.
const RULE_WORD = /졸업|이수|필수|선택|최소|이상|총\s*\d|요건/;
const FACT_CHARS = 150;

/**
 * 답이 꼭 전해야 할 학점 규정 줄: 규정 줄이 있는 가장 맞는 문서의 규정 줄 최대 3개를 원문 그대로.
 * 저가 모델은 같은 결과에서 필수 6학점만 옮기고 선택 17학점을 빠뜨리기를 여러 차례 되풀이했다
 * (2026-12-11 5~8차 측정). 규정 줄은 원문 값(core/counts stated)으로 내고, 답이 빠뜨리면 다시 쓰게 한다(core/answerFacts).
 */
export const creditFacts = (hits = []) => {
  const ruleLines = (hit) => (hit?.creditLines || []).filter((line) => RULE_WORD.test(line));
  const lines = ruleLines(hits.find((hit) => ruleLines(hit).length));
  return lines.slice(0, 3).map((line) => stated(line.length > FACT_CHARS ? `${line.slice(0, FACT_CHARS - 1)}…` : line));
};

const NONE = "맞는 학점 규정 자료가 없습니다.";
const LIBRARY_LIMIT = 40;
/**
 * noneAtAll: 「학점」이 든 자료를 모두 읽었는데 학점 규정 줄이 하나도 없다. 낱말을 바꿔도 결과가 같으므로 그렇게 알린다
 * (2026-12-26 lookup-credit-rule: 이 도구를 두 번, 학교 자료 검색을 한 번 더 불러 7.47 Alt).
 */
export const empty = (query, noneAtAll = false) => ({
  summary: noneAtAll ? "학교 라이브러리에 학점 수를 정한 규정이 없습니다. 검색어를 바꿔 이 도구를 다시 불러도 같습니다." : NONE,
  display: NONE,
  query,
  hits: [],
});

/**
 * 학점 규정 자료인가: 학점 숫자가 든 규정 줄이 있고, 사용자가 물은 낱말(topic, 도구가 붙인 「학점」 제외)이 맞는다.
 * 2026-12-19 커넥터 실측: 「졸업 이수 학점」에 학점 규정이 하나도 없는 공문서 작성 매뉴얼이 나왔다.
 */
export const creditRuleRelevant = (topic) => (item) =>
  (creditRuleLines(item?.content) || []).some((line) => RULE_WORD.test(line)) && libraryRelevant(item, topic);

export default defineTool({
  name: "lookup_credit_rules", mcp: "read", studentData: false,
  label: "학점 규정",
  description: "학교 라이브러리에서 학점·이수 규정을 읽습니다.",
  input: z.object({
    query: z.string().optional(),
  }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "학점·졸업·이수 규정은 lookup_credit_rules로만 확인하세요.",
  ],
  include: notInEvent,
  async handler(ctx, rawArgs = {}) {
    try {
      await resolveAlterContext(ctx?.academyId, ctx?.user, ctx?.seasonId, {
        runner: "event",
        loaded: ctx || {},
      });
    } catch (err) {
      logger.error(`alter lookup_credit_rules denied: ${err.code || err.message}`);
      return denied();
    }
    const query = clip(rawArgs.query, 200) || "학점 규정";
    const schoolId = ctx.school?._id;
    const userId = ctx.user?._id;
    if (!ctx.academyId || !schoolId || !userId) return empty(query);
    try {
      // 학교 자료 검색과 같은 방식으로 찾고, 발췌는 검색어가 모인 곳을 보낸다(본문 앞 400자만 보내던 것).
      // 학점 규정 질문이니 '학점'은 늘 검색어에 넣는다.
      const tokens = libraryQueryTokens(`학점 ${query}`);
      const filter = libraryFilter(visibleListFilter(schoolId, userId), tokens);
      const items = await AiLibraryItem(ctx.academyId).find(filter).select("title content").limit(LIBRARY_LIMIT).lean();
      // 발췌(검색어가 모인 곳)와 함께, 검색어와 상관없이 학점 숫자가 든 줄을 따로 보낸다.
      const hits = rankLibraryHits(items, tokens, { limit: 6, chars: 900, keep: true, relevant: creditRuleRelevant(libraryQueryTokens(rawArgs.query || "")) }).map(({ item, ...hit }) =>
        compact({ ...hit, creditLines: creditRuleLines(item?.content) })
      );
      if (!hits.length) return empty(query, items.length < LIBRARY_LIMIT && !items.some(creditRuleRelevant([])));
      const facts = creditFacts(hits);
      return { summary: readLine(`규정 ${hits.length}건`, "read.creditRules", { n: hits.length }), query, hits, ...withMustSay(facts) };
    } catch (err) {
      logger.error(`alter lookup_credit_rules: ${err.message}`);
      return { summary: "규정을 찾지 못했습니다.", error: "규정을 찾지 못했습니다.", query, hits: [] };
    }
  },
});
