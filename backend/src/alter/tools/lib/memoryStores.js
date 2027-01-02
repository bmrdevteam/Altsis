/**
 * Alter 기억 저장소 두 곳의 규칙(#1357 #1361).
 *
 * - 개인 기억: 나만 보는 선호·맥락(설정 › Alter › 기억, 50개까지).
 * - 학교 맥락: 학교 관리자가 적고 이 학교 사용자 모두의 Alter가 참고하는 글(같은 화면, 30개까지).
 * - 학교 자료(학교 AI 라이브러리)는 기억이 아니다. 지침·규정 문서이고 search_school_library가 찾는다.
 *
 * 「학교 맥락」을 묻는데 학교 자료를 답하고, 학교 맥락에 저장해 달라는데 개인 기억에 저장하던 것은
 * 저장소를 가르는 말이 프롬프트와 도구 어디에도 없어서였다. 저장소 이름을 한 곳에서 정해 같이 쓴다.
 */

export const STORES = Object.freeze(["personal", "school"]);

export const STORE_LABEL = Object.freeze({
  personal: "개인 기억(나만 봄)",
  school: "학교 맥락(이 학교 사용자 모두의 Alter가 참고)",
});

const STORE_NAME = Object.freeze({ personal: "개인 기억", school: "학교 맥락" });

export const storeName = (store) => STORE_NAME[store] || STORE_NAME.personal;

/** 기억 화면 주소(설정 › Alter › 기억). 화면 frontend/src/pages/settings/tab/AlterSettings.tsx의 ?tab=memory. */
export const MEMORY_PAGE = Object.freeze({ kind: "page", title: "설정 › Alter › 기억 열기", path: "/settings?tab=memory" });

const flat = (text) => String(text || "").split(/\s+/).join("");

/** 학교 맥락을 가리키는 말(띄어쓰기 무시). 정규식 대신 목록으로 본다. */
const SCHOOL_WORDS = ["학교맥락", "학교기억"];
/** 기억 저장소를 가리키는 말. */
const MEMORY_WORDS = ["기억", "학교맥락"];

export const saysSchoolStore = (text) => SCHOOL_WORDS.some((word) => flat(text).includes(word));

export const saysMemory = (text) => MEMORY_WORDS.some((word) => flat(text).includes(word));

/** 저장소 이름을 뺀 말(동사만 보려고). */
export const withoutStoreWords = (text) => MEMORY_WORDS.reduce((rest, word) => rest.split(word).join(" "), String(text || ""));

/** 저장할 곳: 모델이 고른 곳, 비었으면 사용자 말에 학교 맥락이 있을 때 학교 맥락, 아니면 개인 기억. */
export const pickStore = (store, userText) => (STORES.includes(store) ? store : saysSchoolStore(userText) ? "school" : "personal");

/** 도구 ctx의 지금 학교. */
export const schoolOf = (ctx) => String(ctx?.school?._id || ctx?.season?.school || "");

/**
 * 기억을 고치거나 지우려는데 설정 찾기가 못 찾았을 때 붙일 한 줄과 바로가기(#1357 ④: 「설정 찾기: 맞는 설정을 찾지 못했습니다」).
 * @returns {{ line: string, links: object[] }}
 */
export const memoryPlace = (text) =>
  saysMemory(text)
    ? {
        line: " 개인 기억·학교 맥락을 보거나 고치거나 지우는 곳은 설정 › Alter › 기억이고, 아래 바로가기로 엽니다. 학교 맥락은 학교 관리자만 고칩니다.",
        links: [MEMORY_PAGE],
      }
    : { line: "", links: [] };

const listed = (note) => (note ? note : "- 없음");

const countWord = (count, shown) => (shown < count ? `${count}개, 아래는 최근 ${shown}개` : `${count}개`);

const shownCount = (note) => String(note || "").split("\n").filter((row) => row.startsWith("- ")).length;

/**
 * 실린 기억이 있을 때만 싣는다. 「Forget that …」에 도구를 부르지 않고 「이 대화에서는 쓰지 않겠습니다」라고만 답해
 * 기억이 그대로 남았다(#2749, 2027-01-02 피클 15묶음).
 */
const FORGET_LINE =
  "위 목록에 있는 것을 잊으라·지우라고 하면(어느 말로 하든, forget that …) 이 대화에서만 쓰지 않겠다고 답하지 말고, remember 도구가 있으면 action remove로 지우기 확인 카드를 만드세요.";

/**
 * 프롬프트 기억 칸: 두 저장소를 늘 이름과 개수와 함께 싣는다. 비어 있어도 0개로 싣는다.
 * 전에는 비면 칸이 아예 없어 모델이 「없다」와 「읽을 수 없다」를 가르지 못했고(#1357),
 * 학교 맥락을 학교 자료로 착각했다(#1361).
 * @param {{ own: string, school: string, personal: number, schoolCount: number|null }} parts schoolCount null이면 학교 맥락을 읽지 못함
 */
export const memoryStoresNote = ({ own = "", school = "", personal = 0, schoolCount = null }) =>
  [
    `개인 기억(나만 봄, ${countWord(personal, shownCount(own))}):\n${listed(own)}`,
    schoolCount === null
      ? "학교 맥락: 지금 학교 소속이 아니라 읽지 않았습니다."
      : `학교 맥락(학교 관리자가 정함, 이 학교 사용자 모두에게 같음, ${countWord(schoolCount, shownCount(school))}):\n${listed(school)}`,
    "기억에 무엇이 있는지 물으면 위 두 목록을 저장소별로 개수와 함께 그대로 답하세요(학교 AI 라이브러리 자료는 기억이 아닙니다). 고치기·지우기 화면은 설정 › Alter › 기억입니다.",
    ...(own || school ? [FORGET_LINE] : []),
  ].join("\n");
