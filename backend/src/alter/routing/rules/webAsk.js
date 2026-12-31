/** 학교 밖 공개 자료를 찾는 말. 챗봇·칩·시연 공급자가 저마다 두던 같은 판정을 한 곳에 모았다. */

/** 공개 웹을 봐야 답할 수 있는 말. 그림을 그려 달라는 말도, 웹 활동을 묻거나 웹 검색 기능을 켜고 끄는 말도 아니다. */
export const asksPublicWeb = (message) => {
  const text = String(message || "");
  return /웹(?!\s*(?:활동|앱)|[^.?!\n]{0,20}(?:켜|켤|끄|끌|꺼))|날씨|뉴스/.test(text) && !/(그림|차트|일러스트|이미지)/.test(text);
};

/** 웹에서 찾아 달라고 시킨 말. 찾은 결과가 답에 있어야 한다(agent/requiredReads.js). */
export const asksToFindOnWeb = (message) => /웹에서[^.?!\n]{0,40}찾/.test(String(message || ""));
