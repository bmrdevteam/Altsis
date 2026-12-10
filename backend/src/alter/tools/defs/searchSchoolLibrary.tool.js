/**
 * 학교 AI 라이브러리(지침·참고 자료)에서 질문과 맞는 자료를 찾는다.
 * 챗봇을 에이전트로 합치면서(2026-12-10) 챗봇이 하던 "학교 자료에 근거한 답"을 도구로 옮겼다.
 * 공개 범위는 화면과 같은 visibleListFilter다. 학점 규정만 보는 lookup_credit_rules와 같은 방식이다.
 */

import { z } from "zod";
import { AiLibraryItem } from "../../../models/index.js";
import { visibleListFilter } from "../../../services/aiLibraryAcl.js";
import { logger } from "../../../log/logger.js";
import { resolveAlterContext } from "../../policy/access.js";
import { defineTool } from "../defineTool.js";
import { notInEvent } from "../lib/chatOnly.js";
import { clip, compact } from "../lib/compact.js";

const HIT_LIMIT = 6;
const EXCERPT_CHARS = 1200;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 조사·짧은 낱말을 빼고 두 글자 이상 낱말만 검색어로 쓴다. */
export const libraryQueryTokens = (query) =>
  String(query || "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .map((token) => token.replace(/(은|는|이|가|을|를|의|에|에서|으로|로|과|와|도)$/u, ""))
    .filter((token) => token.length >= 2)
    .slice(0, 6);

/** 낱말이 제목·본문에 많이 들어간 자료를 앞에 둔다. */
const score = (item, tokens) =>
  tokens.reduce((sum, token) => {
    const re = new RegExp(escapeRegex(token), "gi");
    const inTitle = (String(item.title || "").match(re) || []).length;
    const inBody = (String(item.content || "").match(re) || []).length;
    return sum + inTitle * 3 + Math.min(inBody, 5);
  }, 0);

/** 본문에서 첫 검색어가 나오는 곳 근처를 잘라 보여 준다. */
const excerptAround = (content, tokens) => {
  const text = String(content || "");
  const lower = text.toLowerCase();
  const at = tokens.map((token) => lower.indexOf(token.toLowerCase())).filter((i) => i >= 0);
  const start = at.length ? Math.max(0, Math.min(...at) - 200) : 0;
  return clip(text.slice(start), EXCERPT_CHARS);
};

export default defineTool({
  name: "search_school_library",
  label: "학교 자료",
  description: "학교 AI 라이브러리의 지침·참고 자료에서 질문과 맞는 부분을 찾습니다. 없는 자료는 만들지 않습니다.",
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
      const filter = visibleListFilter(schoolId, userId);
      filter.$and = [
        {
          $or: tokens.flatMap((token) => [
            { title: { $regex: escapeRegex(token), $options: "i" } },
            { content: { $regex: escapeRegex(token), $options: "i" } },
          ]),
        },
      ];
      const items = await AiLibraryItem(ctx.academyId).find(filter).select("title content").limit(40).lean();
      const hits = (items || [])
        .map((item) => ({ item, score: score(item, tokens) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, HIT_LIMIT)
        .map(({ item }) => compact({ title: clip(item.title, 80), excerpt: excerptAround(item.content, tokens) }));
      if (!hits.length) return { summary: "맞는 학교 자료가 없습니다.", query, hits: [] };
      return { summary: `학교 자료 ${hits.length}건`, query, hits };
    } catch (err) {
      logger.error(`alter search_school_library: ${err.message}`);
      return { summary: "자료를 찾지 못했습니다.", error: "자료를 찾지 못했습니다.", query, hits: [] };
    }
  },
});
