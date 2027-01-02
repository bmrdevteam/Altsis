/**
 * Alter 검색 스킬 — 실제 DB·모델을 alterSearchRun의 실행 흐름에 잇는다.
 * 흐름(표 고르기·SQL·실행·설명)과 프롬프트는 alterSearchRun.js에 있다.
 */

import { generateText, resolveProvider, resolveModel } from "./aiProvider.js";
import { logAIUsage } from "./aiUsage.js";
import {
  buildSearchCatalog,
  countCatalogTable,
  loadCatalogTables,
  peekSearchSchema,
} from "./alterSearchCatalog.js";
import { runSelect } from "./alterSearchSql.js";
import { runSearch } from "./alterSearchRun.js";
import { quotedTitleFacts } from "./alterSearchLiteral.js";
import { isSchoolManager } from "../utils/schoolManager.js";

const isSearchStaff = (user, school) => isSchoolManager(user, school?._id || school?.school || school || undefined);

const SEARCH_DEPS = {
  generateText,
  resolveProvider,
  resolveModel,
  logAIUsage,
  buildSearchCatalog,
  peekSearchSchema,
  loadCatalogTables,
  countCatalogTable,
  runSelect,
  isSearchStaff,
  quotedTitleFacts, // 따옴표 글자는 코드가 센다(#1242)
};

/**
 * 권한 있는 학사 데이터를 SQL로 찾는다.
 * explain:false(에이전트 도구)는 설명 모델을 부르지 않고 결과 표 글을 돌려준다. 답은 에이전트가 한 번만 쓴다.
 */
export const executeSearchSkill = (args) => runSearch(args, SEARCH_DEPS);

export {
  blankGroupsLast,
  buildSearchUserNote,
  buildSqlPrompt,
  buildSummaryPrompt,
} from "./alterSearchRun.js";
export { searchAnswerFacts } from "./alterSearchFacts.js";
