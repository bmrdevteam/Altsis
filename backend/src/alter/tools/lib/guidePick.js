/**
 * 에이전트가 안내를 제목으로 골라 읽는 길.
 * 낱말로만 찾으면 「출결」로 물은 말이 「출석」이라 적은 학부모 안내를 놓치고, 맞는 안내를 찾아도 발췌에 답이 든 절이 빠졌다.
 * 에이전트가 두 번 찾고도 「안내에서 확인하지 못했다」고 답했다(2026-12-31 피클 112묶음). 찾은 결과에 제목 목록을 함께 주고, 고른 안내는 통째로 읽힌다.
 */
import { placesLeft } from "../../../services/alterChatGuide.js";
import { guideMenu } from "../../../services/alterGuideRetrieve.js";

export { placeAt, placeList } from "../../../services/alterChatGuide.js";
export { closedPlace, guideContentsPage, linksForAnswer, pageNamed } from "../../../services/alterAnswerPage.js";

const MARK = ":";

const readerOf = (ctx) => ({ auth: ctx.user?.auth, isSchoolManager: !!ctx.isSchoolManager });

/** 읽은 안내(hits)에 없는 소제목 가운데 물은 말과 낱말이 맞는 것 */
export const otherPlaces = (ctx, query, hits) => placesLeft({ query, hits: hits.map((hit) => ({ content: hit.excerpt })), ...readerOf(ctx) });

/** 이 사람이 볼 수 있는 안내의 제목 */
export const guideTitles = (ctx = {}) => guideMenu(readerOf(ctx)).map((one) => one.title);

/** 제목으로 고른 안내를 읽는 검색말 */
export const guideQuery = (title, ask) => `${title}${MARK} ${ask}`;

/**
 * 「제목: 찾는 말」이면 고른 안내, 아니면 null. 제목에도 「:」가 있어 목록의 제목으로 견준다.
 * @param {string} query
 * @param {Array<{ key: string, title: string }>} menu
 * @returns {{ title: string, ask: string } | null}
 */
export const pickedGuide = (query, menu = []) => {
  const said = String(query || "").trim();
  const found = menu.filter((one) => said === one.title || said.startsWith(`${one.title}${MARK}`)).sort((a, b) => b.title.length - a.title.length)[0];
  if (!found) return null;
  return { title: found.title, ask: said.slice(found.title.length + MARK.length).trim() || found.title };
};

/** 찾은 발췌에 답이 없을 때 고를 제목들. 이미 준 안내도 발췌뿐이라 목록에 둔다. */
export const guideShelf = (menu = []) =>
  menu.length
    ? {
        titles: menu.map((one) => one.title),
        how: `발췌에 물은 답이 없으면 못 찾았다고 하기 전에, 답이 있을 만한 제목을 하나 골라 query를 「제목${MARK} 찾는 것」으로 한 번 더 부르세요. 그 안내를 통째로 받습니다. 제목은 문서 이름이지 화면 이름이 아닙니다.`,
      }
    : undefined;
