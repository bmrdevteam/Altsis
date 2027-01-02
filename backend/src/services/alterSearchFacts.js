/** Alter 검색 — 답이 꼭 전해야 할 검색 사실(alterSearchRun.js가 결과에 붙인다). */

import { count, stated } from "../alter/core/counts.js";

// 인원·건수 열(합이 뜻이 있는 열)만 합계를 사실로 낸다. 점수·시간 합은 질문에 따라 뜻이 없을 수 있다.
const COUNT_COLUMN = /(학생\s*수|인원(\s*수)?|명\s*수|건\s*수|횟수|count|cnt)$/i;
const PEOPLE_COLUMN = /(학생|인원|명)/;
// 단위를 열 이름으로만 안다. "count"처럼 무엇을 셌는지 모르는 열에 "건"을 붙이면 답의 "159명"과 어긋나
// 같은 합계가 한 번 더 붙었다(2026-12-11 8차: "합계 159건"). 모르면 숫자만 둔다.
const CASE_COLUMN = /(건\s*수|횟수)$/;

/**
 * 답이 꼭 전해야 할 검색 사실: 인원·건수 열의 합계와 기준 학기. 설명·에이전트 모델을 거치며 실행마다 빠졌다(2026-12-11 7차, 학년별 인원).
 * 코드가 계산한 값만 공통 모양(core/counts)으로 내고, 답이 빠뜨렸을 때만 모델이 답 안에 넣어 다시 쓴다(core/answerFacts).
 */
export const searchAnswerFacts = ({ aggregates = [], rowCount = 0, truncated = false, season = null, seasonScope = "" } = {}) => {
  if (!rowCount || rowCount < 2 || truncated) return [];
  const facts = [];
  for (const stat of aggregates || []) {
    const column = String(stat?.column || "");
    if (!COUNT_COLUMN.test(column.trim()) || !Number.isFinite(stat?.sum) || stat.skipped > 0) continue;
    if (!Number.isInteger(stat.sum)) continue;
    const unit = PEOPLE_COLUMN.test(column) ? "명" : CASE_COLUMN.test(column.trim()) ? "건" : "";
    facts.push(count({ what: "합계", n: stat.sum, unit }));
    break;
  }
  if (!facts.length) return facts;
  const term = [season?.year, season?.term].map((v) => String(v || "").trim()).filter(Boolean).join(" ");
  if (term && seasonScope !== "activated" && seasonScope !== "season") facts.push(stated("기준", term));
  return facts;
};
