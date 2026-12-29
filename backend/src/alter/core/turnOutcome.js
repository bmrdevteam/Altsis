/**
 * 턴 결과 상태(계획 2단계). 쓰기가 어떻게 끝났는지는 답 문장이 아니라 서버가 아는 사실로 정한다.
 *
 * 그동안 카드를 누르기 전인데 「바꿨습니다」라고 답하는 문제를 답 속 동사 목록으로 고쳤다(#697 ~ #1485, 여덟 번 넘게 다시 열림).
 * 동사 목록은 늘 모자란다. 이제 턴이 끝날 때 서버가 이번 턴의 쓰기 결과를 상태 하나로 정하고,
 * 화면은 이 상태로 「아직 저장하지 않았어요」 줄을 직접 그리며, 답 확인(agent/outcomeCheck.js)은 이 상태와 답을 대조한다.
 *
 * 상태:
 * - pending  확인 카드가 떠 있다. 아직 저장하지 않았고 사용자가 카드를 눌러야 저장된다.
 * - asked    쓰기 전에 사용자에게 되묻는 카드를 냈다. 아직 아무것도 저장하지 않았다.
 * - drafted  초안만 만들었다(반영 카드가 없음). 사용자가 옮겨 넣기 전에는 저장되지 않는다.
 * - unsaved  쓰기 도구를 불렀지만 카드가 생기지 않았다(거절·실패·고를 것 남음). 아무것도 저장하지 않았다.
 * - read     쓰기를 하지 않은 턴(읽기·답만).
 * 저장됨(saved)은 카드를 누르는 쪽(확인 라우트)이 다시 읽어 정한다. 채팅 턴 안에서 쓰기는 늘 카드를 거친다.
 */

import { earlierDocs } from "./draftBundle.js";

/** 카드에 그대로 보여 「만들었다」는 말이 사실인 초안의 이름 */
const SHOWN = Object.freeze({ document: "문서", deck: "발표", sheet: "시트", site: "홈페이지" });

export const OUTCOME_STATES = Object.freeze(["pending", "asked", "drafted", "unsaved", "read"]);

/**
 * 이번 턴에 다 써서 보인 글. 한 턴에 여럿을 만들었으면 모두 적는다(core/draftBundle.js). 되묻는 턴에도 준다: 수업안을 만들고 다음 일을 물은
 * 답의 「만들었습니다」를 대조가 「아직 만들지 않았습니다」로 뒤집었다(2026-12-29 ch-14d).
 */
const madeDocs = (draft) => {
  const shown = SHOWN[draft?.kind] ? [...earlierDocs(draft), draft].filter((one) => String(one?.title || "").trim()) : [];
  if (!shown.length) return {};
  return { document: shown.map((one) => String(one.title).trim()).join("」, 「"), made: [...new Set(shown.map((one) => SHOWN[one.kind]).filter(Boolean))].join("·") };
};

/**
 * @param {{ after?: string[], steps?: object[], confirmation?: object|null, ask?: object|null, draft?: object|null, writeTools?: Set<string> }} turn
 * after: 카드에 붙어 누른 뒤 서버가 이어 할 일(사용자 말).
 * document: 카드와 함께 이번 턴에 다 쓴 문서·발표·시트·홈페이지의 이름, made: 그것이 무엇인지. 이것이 없으면 검사기가 이미 고친 문서를
 * 「아직 고치지 않았습니다」로 뒤집는다.
 * @returns {{ state: string, writes: string[], card?: string, document?: string, made?: string, after?: string[] }}
 */
export const turnOutcome = ({ after = [], steps = [], confirmation = null, ask = null, draft = null, writeTools = new Set() } = {}) => {
  const writes = [...new Set((Array.isArray(steps) ? steps : []).map((step) => step?.name).filter((name) => name && writeTools?.has?.(name)))];
  if (confirmation) {
    // 카드 내용(요약)도 싣는다: 답이 카드와 다른 값(카드는 비공개 초안인데 답은 공개)을 말하는지 대조한다(#1757 50R).
    const said = String(confirmation.summary || "").trim().slice(0, 400);
    const card = [String(confirmation.title || "").trim(), said].filter(Boolean).join(" — ");
    return { state: "pending", writes, ...(card ? { card } : {}), ...madeDocs(draft), ...(after.length ? { after } : {}) };
  }
  if (ask) return { state: "asked", writes, ...madeDocs(draft) };
  if (draft) return { state: "drafted", writes };
  if (writes.length) return { state: "unsaved", writes };
  return { state: "read", writes };
};

/** 모델·답 확인에 줄 상태 설명(한 줄). */
export const OUTCOME_FACT = Object.freeze({
  pending: "확인 카드가 떠 있고 사용자는 아직 누르지 않았다. 이번 턴에 저장·게시·변경·삭제·전송된 것은 하나도 없다. 카드를 누르면 그때 반영된다.",
  asked: "쓰기 전에 사용자에게 되묻는 카드를 냈다. 이번 턴에 저장·게시·변경된 것은 하나도 없고, 확인 카드도 없다.",
  drafted: "초안만 만들었다. 사용자가 옮겨 넣기 전에는 어디에도 저장되지 않았다.",
  unsaved: "쓰기를 시도했지만 확인 카드가 만들어지지 않았다. 이번 턴에 저장·게시·변경된 것은 하나도 없고, 누를 확인 카드도 없다.",
  read: "이번 턴에는 쓰기 도구를 부르지 않았다(읽기·답만). 이번 턴에 저장·게시·변경·삭제·전송된 것은 하나도 없고, 누를 확인 카드도 없다.",
});
