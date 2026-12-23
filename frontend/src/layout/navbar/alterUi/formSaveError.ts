import { notice, noticeHistory, type TLocalNotice } from "./localNotice";

/**
 * 초안을 「양식으로 저장」하다 실패한 까닭을 사람 말로. 같은 제목이 이미 있으면 서버가 409를 주는데
 * 화면에는 "Request failed with status code 409"만 떴다(#824). 까닭과 다음에 할 일을 함께 알린다.
 */
export const formSaveErrorNotice = (err: any, title: string): TLocalNotice => {
  const status = err?.response?.status;
  if (status === 409) return notice("formDuplicate", { title });
  if (status === 403) return notice("formNoPermission");
  const message = String(err?.response?.data?.message || "");
  return message && !/status code/i.test(message) ? notice("text", { text: message }) : notice("formSaveFailed");
};

/** 같은 까닭의 한국어 문장(대화 기록에 남는 글). 문장은 localNotice 한 곳에 있다. */
export const formSaveErrorText = (err: any, title: string): string => noticeHistory([formSaveErrorNotice(err, title)]);
