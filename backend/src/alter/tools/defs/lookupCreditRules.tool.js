/**
 * Read-only credit-rule lookup from the school library the teacher can see.
 */

import { z } from "zod";
import { AiLibraryItem } from "../../../models/index.js";
import { visibleListFilter } from "../../../services/aiLibraryAcl.js";
import { logger } from "../../../log/logger.js";
import { resolveAlterContext } from "../../policy/access.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { clip, compact } from "../lib/compact.js";
import { creditRuleLines, libraryFilter, libraryQueryTokens, rankLibraryHits } from "../lib/libraryRetrieval.js";

const denied = () => ({
  summary: "권한이 없습니다.",
  error: "권한이 없습니다.",
  hits: [],
});

const empty = (query) => ({ summary: "규정 없음", query, hits: [] });

export default defineTool({
  name: "lookup_credit_rules",
  label: "학점 규정",
  description: "학교 라이브러리에서 학점·이수 규정을 읽습니다. 없는 규정은 만들지 않습니다.",
  input: z.object({
    query: z.string().optional(),
  }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "학점·졸업·이수 규정은 lookup_credit_rules로만 확인하세요. 도구에 없는 규정은 만들지 마세요.",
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
      const items = await AiLibraryItem(ctx.academyId).find(filter).select("title content").limit(40).lean();
      // 발췌(검색어가 모인 곳)와 함께, 검색어와 상관없이 학점 숫자가 든 줄을 따로 보낸다.
      const hits = rankLibraryHits(items, tokens, { limit: 6, chars: 900, keep: true }).map(({ item, ...hit }) =>
        compact({ ...hit, creditLines: creditRuleLines(item?.content) })
      );
      if (!hits.length) return empty(query);
      return { summary: `규정 ${hits.length}건`, query, hits };
    } catch (err) {
      logger.error(`alter lookup_credit_rules: ${err.message}`);
      return { summary: "규정을 찾지 못했습니다.", error: "규정을 찾지 못했습니다.", query, hits: [] };
    }
  },
});
