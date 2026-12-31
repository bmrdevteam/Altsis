/**
 * 학교 AI 라이브러리(지침·참고 자료)에서 질문과 맞는 자료를 찾는다.
 * 챗봇을 에이전트로 합치면서(2026-12-10) 챗봇이 하던 "학교 자료에 근거한 답"을 도구로 옮겼다.
 * 공개 범위는 화면과 같은 visibleListFilter다. 학점 규정만 보는 lookup_credit_rules와 같은 방식이다.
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
import { libraryFilter, libraryQueryTokens, nearHits, rankLibraryHits } from "../lib/libraryRetrieval.js";

const HIT_LIMIT = 6;
const EXCERPT_CHARS = 1200;

export { libraryQueryTokens };

export default defineTool({
  name: "search_school_library", mcp: "read", studentData: false,
  label: "학교 자료",
  description: "학교 AI 라이브러리의 지침·참고 자료에서 질문과 맞는 부분을 찾습니다.",
  input: z.object({ query: z.string().max(200) }).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "학교 교육과정·지침·행사 운영·학교 고유 규정처럼 학교 자료에 있을 내용은 search_school_library로 찾고, 근거로 쓴 자료 이름을 함께 말하세요. 일반 지식 질문이나 글쓰기에는 부르지 않아도 됩니다.",
  ],
  include: notInEvent,
  async handler(ctx, rawArgs = {}) {
    try {
      await resolveAlterContext(ctx?.academyId, ctx?.user, ctx?.seasonId, {
        runner: "event",
        loaded: ctx || {},
      });
    } catch (err) {
      logger.error(`alter search_school_library denied: ${err.code || err.message}`);
      return { summary: "권한이 없습니다.", error: "권한이 없습니다.", hits: [] };
    }
    const query = clip(rawArgs.query, 200);
    const tokens = libraryQueryTokens(query);
    const schoolId = ctx.school?._id;
    const userId = ctx.user?._id;
    if (!ctx.academyId || !schoolId || !userId || !tokens.length) {
      return { summary: "찾을 낱말이 없습니다.", query, hits: [] };
    }
    try {
      const filter = libraryFilter(visibleListFilter(schoolId, userId), tokens);
      const items = await AiLibraryItem(ctx.academyId).find(filter).select("title content").limit(40).lean();
      const hits = rankLibraryHits(items, tokens, { limit: HIT_LIMIT, chars: EXCERPT_CHARS }).map(compact);
      if (!hits.length) {
        const near = nearHits(items, tokens, { chars: EXCERPT_CHARS }).map(compact);
        if (!near.length) return { summary: "맞는 학교 자료가 없습니다.", query, hits: [] };
        return { summary: readLine(`학교 자료 ${near.length}건`, "read.libraryHits", { n: near.length }), query, hits: near, note: "찾은 말이 모두 들어 있지는 않지만 제목이 가까운 자료입니다. 글을 읽고 묻는 것과 맞으면 근거로 쓰고, 다른 이야기면 맞는 자료가 없다고 하세요." };
      }
      return { summary: readLine(`학교 자료 ${hits.length}건`, "read.libraryHits", { n: hits.length }), query, hits };
    } catch (err) {
      logger.error(`alter search_school_library: ${err.message}`);
      return { summary: "자료를 찾지 못했습니다.", error: "자료를 찾지 못했습니다.", query, hits: [] };
    }
  },
});
