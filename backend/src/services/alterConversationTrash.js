/**
 * 지운 Alter 대화의 표시와 보관 기간. 화면에서는 바로 사라지고, 기간이 지나면 services/alterConversationPurge.js가 실제로 지운다.
 */

/** 자료 휴지통(services/drive/limits.js)과 같은 30일. */
export const DELETED_CONVERSATION_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 대화를 지울 때 적는 칸. purgeAt이 있는 대화만 실제로 지워진다.
 * 이 칸이 생기기 전에 지운 대화에는 purgeAt이 없어, 배포만으로 한꺼번에 지워지지 않는다.
 */
export const deletedFields = (now = new Date()) => ({
  isDeleted: true,
  status: "idle",
  purgeAt: new Date(now.getTime() + DELETED_CONVERSATION_DAYS * DAY_MS),
});
