import { readLine } from "../../core/sayLine.js";
import { z } from "zod";
import { retrieveAlterGuide, guideHeadings, guideMenu, guideTermWeights, hintedKeys, readGuides } from "../../../services/alterGuideRetrieve.js";
import { topicTerms } from "../../core/searchTerms.js";
import { buildAlterGuideLinks, normalizeAlterGuideLinks } from "../../../services/alterGuideLinks.js";
import { withRecordItems } from "../../../services/schoolRecordItems.js";
import { logger } from "../../../log/logger.js";
import { defineTool } from "../defineTool.js";
import { clip, compact } from "../lib/compact.js";
import {
  GUIDE_CANDIDATES,
  GUIDE_CHARS,
  GUIDE_HITS,
  guideTitleForModel,
  rankGuideHit,
} from "../lib/guideRank.js";
import { guideQueryForSchool, withoutSchoolWords } from "../lib/schoolVocabulary.js";
import { courseTabLink } from "../lib/courseTabLink.js";
import { guideShelf, pickedGuide } from "../lib/guidePick.js";

export default defineTool({
  name: "search_product_guide", mcp: "read", studentData: false,
  label: "제품 안내",
  description: "메뉴·입력 방법(어디서/어떻게/방법). 할 일과 함께 물으면 같은 턴에 호출.",
  input: z.object({
    query: z.string(),
  }),
  permission: { roles: ["teacher", "student"], access: "self" },
  readOnly: true,
  untrustedOutput: true,
  promptHints: [
    "화면의 어디서/어떻게를 물으면 search_product_guide도 같은 턴에 호출하세요. 할 일만으로 화면 위치를 만들지 마세요.",
    "메뉴·알림·기능은 search_product_guide 결과에 나온 것만 안내하세요.",
  ],
  async handler(ctx, rawArgs = {}) {
    const loadGuide = ctx.deps?.retrieveAlterGuide || retrieveAlterGuide;
    const query = clip(rawArgs.query, 500);
    if (!query) {
      return { summary: "검색어 없음", error: "query가 필요합니다.", hits: [] };
    }
    try {
      const who = { auth: ctx.user?.auth, isSchoolManager: !!ctx.isSchoolManager };
      const menu = guideMenu(who);
      const picked = pickedGuide(query, menu);
      if (picked) {
        const read = withRecordItems(readGuides({ titles: [picked.title], query: picked.ask, ...who, locale: ctx.turnLanguage }), { school: ctx.school, registration: ctx.registration, manager: who.isSchoolManager });
        const shown = clip(picked.title, 30);
        return {
          display: readLine(`‘${shown}’ 찾음: 안내 1건`, "read.guide", { query: shown, n: 1 }),
          summary: "안내 1건",
          query,
          hits: read.map((hit) => ({ title: clip(guideTitleForModel(hit.title), 80), doc: clip(hit.key, 160), excerpt: hit.content })),
          links: normalizeAlterGuideLinks(buildAlterGuideLinks(read.slice(0, 1), { user: ctx.user, school: ctx.school, registration: ctx.registration, message: ctx.userMessage || ctx.message || query })),
        };
      }
      // 학교가 부르는 이름("수행평가", "2학년 과학")을 안내의 말로 옮긴다. 안내는 모든 학교에 같은 말로 쓰여 있다.
      const school = guideQueryForSchool(query, ctx.season);
      // 답할 언어(agent/turnLanguage.js가 정해 ctx에 싣는다). 그 언어판이 있는 문서만 그 판으로 오고 나머지는 한국어판이다.
      const locale = ctx.turnLanguage;
      const hits = loadGuide({
        query: school.query,
        auth: ctx.user?.auth,
        isSchoolManager: !!ctx.isSchoolManager,
        limit: GUIDE_CANDIDATES,
        perDoc: 4,
        wholeSections: true,
        locale,
      });
      const rawWeights = (ctx.deps?.guideTermWeights || guideTermWeights)({
        query: school.query,
        auth: ctx.user?.auth,
        isSchoolManager: !!ctx.isSchoolManager,
        locale,
      });
      const weights = withoutSchoolWords(rawWeights, school.known);
      const headings = (ctx.deps?.guideHeadings || guideHeadings)({
        auth: ctx.user?.auth,
        isSchoolManager: !!ctx.isSchoolManager,
        locale,
      });
      // 주제 낱말만으로 기능 이름 표를 본다. 묻는 말 전체로 보면 "Alter 알림"이 채팅 안내를 가리킨다.
      const featureKeys = hintedKeys(topicTerms(weights, headings).join(" "));
      const ranked = (hits || []).map((hit, order) => rankGuideHit(hit, school.query, order, weights, headings, featureKeys));
      // 그 기능을 다룬 안내(제목·소제목에 검색어)를 지나가는 언급보다 앞에 둔다.
      ranked.sort((a, b) => Number(b.topical) - Number(a.topical) || b.score - a.score || a.order - b.order);
      const useful = ranked.filter((row) => row.score > 0 && row.excerpt);
      // 같은 문서의 다른 조각이 같은 절로 넓혀져 같은 발췌가 되면 하나만 둔다. 두 번째 자리는 다른 안내에 쓴다.
      const seen = new Set();
      const chosen = (useful.length ? useful : ranked.filter((row) => row.excerpt))
        .filter((row) => {
          const key = `${row.hit?.key}\u0000${row.excerpt}`;
          return seen.has(key) ? false : seen.add(key);
        })
        .slice(0, GUIDE_HITS);
      // 바로가기는 그 기능을 다룬 안내에만 붙인다. 지나가는 언급에 붙이면 엉뚱한 화면으로 보낸다.
      const rows = chosen.filter((row) => row.topical).map((row) => row.hit);
      const projected = chosen.map((row) =>
        compact({
          title: clip(guideTitleForModel(row.hit.title), 80),
          doc: clip(row.hit.key, 160),
          excerpt: clip(row.excerpt, GUIDE_CHARS),
          onlyMentioned: row.topical ? undefined : true,
        })
      );
      const covered = chosen.some((row) => row.topical);
      const linkCtx = {
        user: ctx.user,
        school: ctx.school,
        registration: ctx.registration,
        message: ctx.userMessage || ctx.message || query,
      };
      // 화면 바로가기는 답의 근거가 된 첫 안내의 것만 둔다. 함께 걸린 다른 안내("평가 양식" 관리)의 화면을 붙이면
      // 점수를 넣으려는 사람을 양식 설정 화면으로 보낸다(2026-12-12 측정). 다른 안내는 안내 문서 바로가기만.
      const guideLinks = [
        ...buildAlterGuideLinks(rows.slice(0, 1), linkCtx),
        ...buildAlterGuideLinks(rows.slice(1), linkCtx).filter((link) => link.kind === "guide"),
      ];
      const courseLink = rows[0]
        ? await courseTabLink(ctx, query, rows[0].key).catch(() => null)
        : null;
      const links = normalizeAlterGuideLinks(courseLink ? [courseLink, ...guideLinks] : guideLinks);
      const onlyMentions = projected.length > 0 && !covered;
      const found = !projected.length ? "안내 없음" : onlyMentions ? "이 기능을 다룬 안내 없음" : `안내 ${projected.length}건`;
      return {
        // 생각 과정에는 무엇을 찾았는지도 보인다. 찾은 말이 빗나가면 사용자도(측정하는 사람도) 그걸 보고 고칠 수 있다.
        display: readLine(`‘${clip(query.replace(/\s+/g, " "), 30)}’ 찾음: ${found}`, !projected.length ? "read.guideNone" : onlyMentions ? "read.guideOff" : "read.guide", { query: clip(query.replace(/\s+/g, " "), 30), ...(projected.length && !onlyMentions ? { n: projected.length } : {}) }),
        summary: [
          found,
          courseLink ? `바로가기(코드로 찾음): ${courseLink.title} 탭으로 바로 가는 버튼이 답 아래에 붙습니다.` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        query,
        hits: projected,
        links,
        otherGuides: guideShelf(menu),
        ...(onlyMentions
          ? {
              note: "제품 안내에 이 기능만 다룬 곳은 없고 다른 기능 안내에 함께 나옵니다. 발췌에 적힌 것만 말하고, 거기 없는 위치·메뉴는 짐작하지 말고 안내에서 찾지 못했다고 하세요.",
            }
          : {}),
      };
    } catch (err) {
      logger.error(`alter agent search_product_guide: ${err.message}`);
      return { summary: "안내 검색 실패", error: "제품 안내를 찾지 못했습니다.", hits: [] };
    }
  },
});
