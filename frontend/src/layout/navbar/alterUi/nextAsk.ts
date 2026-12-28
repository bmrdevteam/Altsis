/**
 * 빈 입력 칸에 흐리게 보일 추천 글 하나를 고른다. 넣기(→·Tab)는 ChatInputBar가 한다.
 *
 * 답을 받은 뒤에는 그 답과 함께 온 추천(서버 alter/core/nextAsk.js)만 보인다. 없으면 아무것도 보이지 않는다.
 * 새 대화에서는 화면마다 정해 둔 부탁을 보인다. 챗봇은 학교 자료를 찾아보지 못하므로 열어 둔 화면의 자료나 자기 글로 답할 수 있는
 * 부탁(일정 화면의 일정, 문서 화면의 가정통신문)만 보인다.
 */
import i18n from "i18n";
import type { TAlterPageContext, TAlterSkillId } from "contexts/alterContext";
import type { ChatMessage } from "./chatMessage";
import { hasHangul, koreanScreen } from "./say";

/** 화면마다 정해 둔 첫 부탁. 여기 없는 화면은 일정을 본다. */
const teacherFirstAsk = (pageType?: TAlterPageContext["pageType"]) => {
  switch (pageType) {
    case "course-list":
    case "course":
    case "evaluation":
      return i18n.t("alter:nextAsk.evaluation");
    case "archive":
      return i18n.t("alter:nextAsk.archive");
    case "docs":
    case "document":
      return i18n.t("alter:nextAsk.letter");
    case "board":
      return i18n.t("alter:nextAsk.board");
    default:
      return i18n.t("alter:nextAsk.week");
  }
};

/** 챗봇이 열어 둔 화면만 보고 답할 수 있는 첫 부탁이 있는 화면. 학생은 일정 화면뿐이다. */
const chatCanAnswer = (pageType: TAlterPageContext["pageType"] | undefined, student: boolean) =>
  pageType === "calendar" || (!student && (pageType === "docs" || pageType === "document"));

export const nextAskOf = ({
  messages,
  skill,
  pageType,
  student,
}: {
  messages: Pick<ChatMessage, "role" | "nextAsk">[];
  skill: TAlterSkillId;
  pageType?: TAlterPageContext["pageType"];
  student: boolean;
}): string => {
  if (skill !== "agent" && skill !== "chat") return "";
  const last = messages[messages.length - 1];
  if (!last) {
    if (skill === "chat" && !chatCanAnswer(pageType, student)) return "";
    return student ? i18n.t("alter:nextAsk.week") : teacherFirstAsk(pageType);
  }
  const ask = (last.role === "assistant" && last.nextAsk) || "";
  return !koreanScreen() && hasHangul(ask) ? "" : ask; // 답을 받은 뒤 화면 언어를 바꾼 경우
};
