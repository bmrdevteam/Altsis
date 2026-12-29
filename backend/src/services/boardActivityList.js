/**
 * 보드 활동 탭 목록에 보이는 활동의 규칙 한 곳(#1701).
 * 활동 탭(controllers/altForms.js find)과 Alter 검색의 alt_forms 표(services/alterSearchCatalog.js)가 같이 쓴다.
 * 전에는 검색이 「모든 응답을 볼 수 있으면 남의 비공개 초안도」 보여, 활동 탭이 0건인 보드에서
 * 다른 사람이 만든 초안 5개를 근거로 답했다(#1189 보드 목록, #1242 양식 목록과 같은 갈래).
 *  - 지운 활동(isActive false)은 없다.
 *  - 비공개 초안은 만든 사람에게만 보인다(보드 관리자라도 남의 초안은 목록에 없다).
 *  - 그 밖에는 활동 구성원(isFormMember).
 * 웹앱(kind "app")은 활동 탭에 나오지 않는다(화면 boardAppVisibility.ts). 응답 API는 웹앱도 돌려주므로 Alter 쪽에서만 거른다.
 */
import { isFormMember } from "./altForms.js";

const idText = (value) => (value == null ? "" : String(value?._id ?? value));

/** 활동 탭 목록에 이 사람에게 보이는 활동인가(웹앱 제외 전). */
export const isOnBoardActivityList = (form, board, user, schoolRole = null) => {
  if (!form || form.isActive === false) return false;
  if (form.isDraft) return Boolean(idText(form.creator)) && idText(form.creator) === idText(user?._id);
  return isFormMember(form, board, user, schoolRole);
};

/** 활동 탭이 보여 주지 않는 웹앱 활동. */
export const isBoardAppForm = (form) => form?.kind === "app";
