import { classText, screenLocale } from "utils/activityOutput/locale";
import { nameWithLoginId } from "utils/personId";

type TPicked = { user?: unknown; userId?: string; userName?: string; grade?: string; group?: string };

/** 고른 학생의 학년과 반(「2학년 1반」). 적혀 있지 않으면 "" */
export const pickedClass = ({ grade, group }: TPicked): string => classText({ grade, group }, screenLocale());

/** 「사람」 질문의 답 한 사람: 학생은 `이름 학년 반`, 그 밖은 `이름(아이디)` */
export const pickedPersonText = (person: TPicked, gap = ""): string => {
  const room = pickedClass(person);
  return room ? `${person.userName || ""} ${room}` : nameWithLoginId(person, gap);
};
