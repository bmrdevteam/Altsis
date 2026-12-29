/**
 * 기안문·공문을 쓸 때 따를 학교의 작성 규칙을 AI 라이브러리에서 찾는다.
 *
 * 학교는 「공문서 작성법」 같은 자료를 라이브러리에 올려 두고 쓴다(제목 짓는 법, 관련 근거, 붙임·끝 표시, 물건 구입 회람자…).
 * 전에는 모델이 스스로 찾을 때만 읽혀 규칙을 어긴 기안이 나왔다. 결재 문서를 쓰는 길에서는 코드가 늘 찾아 함께 준다.
 * 자료가 길면 이번 문서와 가까운 부분(물건 구입·행사·외부 발송 예시 등)과 일반 원칙만 고른다. 공개 범위는 화면과 같다.
 */
import { AiLibraryItem } from "../models/index.js";
import { logger } from "../log/logger.js";
import { visibleListFilter } from "./aiLibraryAcl.js";
import { pickRules, ruleScore, TOPIC } from "./docForm/rules.js";

export { pickRules, ruleScore, writingRulesText } from "./docForm/rules.js";

const load = (academyId, schoolId, userId) =>
  AiLibraryItem(academyId)
    .find({ $and: [visibleListFilter(schoolId, userId), { content: { $regex: TOPIC.join("|") } }] })
    .select("title content")
    .limit(40)
    .lean();

/**
 * @param {{ academyId: string, schoolId: any, userId: any, about?: string, chars?: number, find?: Function }} args about: 이번에 쓸 문서(요청 글·제목)
 * @returns {Promise<{ title: string, text: string } | null>} 못 찾으면 null(쓰기를 막지 않는다)
 */
export const loadWritingRules = async ({ academyId, schoolId, userId, about = "", chars, find = load }) => {
  if (!academyId || !schoolId || !userId) return null;
  try {
    const items = await find(academyId, schoolId, userId);
    const best = (items || []).map((item) => ({ item, score: ruleScore(item) })).filter((one) => one.score > 0).sort((a, b) => b.score - a.score)[0];
    return best ? { title: String(best.item.title || "").slice(0, 80), text: pickRules(best.item.content, about, chars) } : null;
  } catch (err) {
    logger.error(`school writing rules: ${err.message}`);
    return null;
  }
};
