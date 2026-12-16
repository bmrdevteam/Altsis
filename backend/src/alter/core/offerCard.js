/**
 * 카드로 내는 다음 할 일(offer.card). No domain imports.
 *
 * 도구가 다음 길(offer)을 주면 답이 그 길을 말로 제안하게 했다(services/alterAgentProtocol.js offerNote).
 * 그런데 권한 열기처럼 확인 카드로 바로 낼 수 있는 길은, 모델이 「열어 드릴까요?」라고 말로 묻고 끝내면
 * 사용자가 한 번 더 말해야 카드가 나왔다(#1149 30라운드: 같은 요청 두 번 중 한 번만 카드).
 * 카드는 누르기 전에는 아무것도 바꾸지 않는 물음이므로, offer.card인 길은 말 대신 카드로 묻게 한다.
 */

/** 도구 결과의 offer에서 고리가 들고 있을 값. */
export const offerOf = (offer) => ({ tool: String(offer.tool), text: String(offer.text).slice(0, 400), card: offer.card === true });

/** 말로 묻고 끝난 답을 한 번 돌려보내 그 도구로 카드를 내게 하는 말. */
export const offerCardNote = (offer) =>
  `답을 끝내기 전에: 도구가 다음 길을 줬습니다. ${offer.text} 이 일은 말로 묻지 말고 확인 카드로 묻습니다. 카드는 사용자가 누르기 전에는 아무것도 바꾸지 않습니다. 지금 이 도구를 불러 카드를 내세요: ${offer.tool}. 답에는 처음 요청을 왜 하지 못했는지와 카드를 누르면 무엇이 바뀌는지를 쓰세요. 카드를 낼 수 없으면 그 까닭을 그대로 말하세요.`;
