/**
 * 빈 답(#1247). 모델이 도구를 부른 뒤 글 없이 끝내면 사용자는 「확인한 내용이 없습니다」만 받고 왜 안 됐는지, 무엇을 할지 몰랐다
 * (양식 초안을 취소한 대화에서 새 설문 만들기를 두 번 청했는데 두 번 다 그 한 줄). 빈 답은 한 번 돌려보내 도구가 돌려준 사실로
 * 까닭과 다음 행동을 쓰게 하고(services/alterAgentProtocol.js), 그래도 비면 마지막 손질(postProcess)이 이 글을 쓴다.
 */

export const EMPTY_ANSWER_NOTE =
  "답이 비어 사용자가 아무것도 받지 못합니다. 도구를 다시 부르지 말고, 이번 요청을 했는지, 못 했으면 도구가 알려 준 까닭과 사용자가 할 다음 행동(어느 화면·도구, 무엇을 정해 주면 되는지)을 한두 문장으로 답하세요.";

const TABLE_RULE = /^\s*\|[\s:|-]*-[\s:|-]*\|?\s*$/;
/** 표의 머리글만 쓰고 끝난 답인가. 두 학생의 점수 표를 머리글 한 줄로 끝내, 「Try again」을 눌러야 답이 나왔다(#2847 54·58묶음). */
export const endsAtTableHead = (text) => TABLE_RULE.test(String(text || "").trimEnd().split("\n").pop());
export const TABLE_HEAD_NOTE =
  "답이 표의 머리글에서 끊겨 사용자가 내용을 받지 못합니다. 도구를 다시 부르지 말고, 이번 요청의 답을 처음부터 끝까지 다시 쓰세요. 표에는 줄마다 값을 모두 채우고, 들어줄 수 없는 부탁이 있으면 그 까닭과 대신 할 수 있는 길을 글로 적으세요.";

export const EMPTY_ANSWER_FALLBACK =
  "이번 요청에 답을 만들지 못했습니다. 저장하거나 바꾼 것은 없습니다. 같은 요청을 한 번 더 보내 주시거나, 무엇을 어디에 할지(예: 어느 보드에 어떤 활동) 조금 더 알려 주시면 이어서 하겠습니다.";

/** 글은 비었지만 만든 것이 있으면 그것을 알린다(2026-12-26 측정: 안내문을 만들고도 「답을 만들지 못했습니다」라고 나감). */
export const emptyAnswerText = (result, english = false) => {
  const title = String(result?.draft?.title || "").trim();
  if (result?.draft) {
    const name = title ? `「${title}」 ` : "";
    return english
      ? `The draft ${name}is ready. Check it in the preview card. If something is off, tell me which part to change.`
      : `${name}초안을 만들었습니다. 미리보기 카드에서 확인하고, 고칠 곳이 있으면 어디인지 알려 주세요.`;
  }
  if (result?.confirmation) {
    return english ? "The confirmation card is ready. Nothing is saved until you press it." : "확인 카드를 만들었습니다. 카드를 누르기 전에는 저장되지 않습니다.";
  }
  return EMPTY_ANSWER_FALLBACK;
};
