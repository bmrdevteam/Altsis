/**
 * 챗봇이 제품 안내를 스스로 찾아 읽는 길. 「어디서·어떻게」 같은 낱말이 있어야만 안내를 싣던 때에는 「학부모가 자녀 출결도 볼 수 있어?」처럼
 * 다르게 물은 말에 안내 없이 「확인할 수 없습니다」라고 답했다(2026-12-31 피클 110묶음). 묻는 꼴을 낱말로 늘리지 않고, 안내의 제목 목록을 보여 준 뒤
 * 답에 필요한 안내를 모델이 고르게 한다. 고른 턴만 그 안내를 싣고 한 번 더 부른다.
 */
import { CHAT_GUIDE_MARK } from "./alterChatBoundary.js";
import { guideMenu, guidePlaces, readGuides } from "./alterGuideRetrieve.js";

const PICKS = 2;
const MARK_END = "]]";

/** 챗봇 지시에 싣는 안내 목록. 볼 수 있는 안내가 없으면 빈 글 */
export const chatGuideNote = (who) => {
  const titles = guideMenu(who).map((one) => one.title);
  if (!titles.length) return "";
  return `[Altsis 안내 찾아보기]
Altsis의 기능·화면·메뉴 위치·권한(누가 무엇을 볼 수 있고 할 수 있는지)·쓰는 법을 묻는 말인데 이 지시에 그 답이 없으면, 모른다거나 확인할 수 없다고 하지 말고 다른 말 없이 ${CHAT_GUIDE_MARK}제목${MARK_END} 한 줄만 답하세요. 제목은 아래에서 고르고, 둘이 필요하면 쉼표로 잇습니다(${PICKS}개까지). 그 안내를 받아 다시 답하게 됩니다.
답에 Altsis 화면이나 메뉴를 적으려면 먼저 안내를 읽어야 합니다. 아래 제목은 문서 이름이지 화면 이름이 아닙니다.
이 학교가 정하는 기준이나 수치를 묻는 말에는 다른 학교나 교육과정의 수치를 대신 적지 말고, 그것을 볼 수 있는 화면의 안내를 찾습니다.
수업·상담·행정의 일반 지식을 묻는 말에는 쓰지 않습니다.
안내 제목: ${titles.join(" / ")}`;
};

/** 답이 안내를 찾아 달라는 표시면 그 제목들, 아니면 null */
export const askedGuides = (text) => {
  const raw = String(text || "");
  const at = raw.indexOf(CHAT_GUIDE_MARK);
  if (at < 0) return null;
  const rest = raw.slice(at + CHAT_GUIDE_MARK.length);
  const end = rest.indexOf(MARK_END);
  return (end < 0 ? rest.split("\n")[0] : rest.slice(0, end)).split(/[,/]/).map((one) => one.trim()).filter(Boolean).slice(0, PICKS);
};

/** 고른 안내에서 이 물음에 맞는 곳 */
export const guidesFor = ({ titles, query, ...who }) => readGuides({ titles, query, ...who });

/** 읽은 글에 없는 소제목만 남긴 목록. 읽은 안내에 답이 없을 때 번호로 다시 고른다. */
export const placesLeft = ({ hits = [], ...ask }) => guidePlaces(ask).filter((place) => !hits.some((hit) => String(hit.content || "").includes(`# ${place.heading}`)));
export const placeList = (places) => places.map((place, n) => [`${n + 1}. ${place.title} › ${place.heading}`, place.excerpt].filter(Boolean).join("\n")).join("\n\n");
/** 적은 번호의 소제목. 번호가 없거나 목록 밖이면 null */
export const placeAt = (said, places) => places[Number(String(said || "").match(/\d+/)?.[0]) - 1] || null;

const placeNote = (places) => `[다른 안내의 소제목]
위 안내에 물은 것의 답이 없으면 안내에 없다고 답하기 전에 아래를 봅니다. 아래도 안내 문서의 글이고, 문단을 몇 개만 옮긴 것입니다. 여기에 답이 있으면 그대로 답하고, 그 소제목을 더 읽어야 답할 수 있으면 다른 말 없이 ${CHAT_GUIDE_MARK}번호${MARK_END} 한 줄만 답하세요. 그곳을 받아 다시 답하게 됩니다. 위 안내로 답이 되면 그대로 답합니다.
${placeList(places)}`;

/**
 * 답을 받는다. 안내를 찾아 달라는 표시가 오면 그 안내를 실은 지시로 다시 부르고, 거기에도 답이 없다고 하면 소제목으로 한 번 더 찾는다.
 * @param {{ ask: (systemInstruction: string) => Promise<{ text: string }>, systemInstruction: string, query: string, who: object, withGuides: (hits: object[]) => string }} args
 * @returns {Promise<{ text: string, hits: object[] }>} hits: 읽은 안내(바로가기를 붙인다)
 */
export const answerWithGuides = async ({ ask, systemInstruction, query, who, withGuides }) => {
  const first = await ask(systemInstruction);
  const titles = askedGuides(first?.text);
  if (!titles) return { text: first?.text || "", hits: [] };
  const hits = guidesFor({ titles, query, ...who });
  const places = placesLeft({ query, hits, ...who });
  const second = await ask([withGuides(hits), places.length && placeNote(places)].filter(Boolean).join("\n\n"));
  const again = askedGuides(second?.text);
  if (!again) return { text: second?.text || "", hits };
  const place = placeAt(again[0], places);
  if (!place) return { text: "", hits }; // 안내를 받고도 표시만 적으면 답이 없는 것이다. 표시를 화면에 보이지 않는다.
  const found = guidesFor({ titles: [place.title], query: place.heading, ...who });
  const third = await ask(withGuides(found));
  return { text: askedGuides(third?.text) ? "" : third?.text || "", hits: found };
};
