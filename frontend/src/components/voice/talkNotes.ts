/** 받아쓴 글을 대화 정리로 만들어 달라고 한다(backend routes/talkNotesHandler.js). 소리는 가지 않고 글만 간다. */
import i18n from "i18n";
import axios from "axios";

export type TTalkNotes = {
  talked: string[];
  decisions: string[];
  todos: { task: string; who: string; due: string }[];
};

/** 대화 정리에 적는 이름 */
export type TNotesWord = "talked" | "decisions" | "todos" | "task" | "who" | "due" | "said";
export const notesWord = (name: TNotesWord): string => i18n.t(`common:voice.notesDoc.${name}` as const);

/** 할 일 표. 첫 줄은 칸 이름이고, 아무도 말하지 않은 칸(맡은 이, 언제까지)은 뺀다 */
export const todoRows = (todos: TTalkNotes["todos"]): string[][] => {
  const names = (["task", "who", "due"] as const).filter((name) => name === "task" || todos.some((todo) => todo[name]));
  return [names.map(notesWord), ...todos.map((todo) => names.map((name) => todo[name]))];
};

/** @param season Alter가 일하는 곳(utils/alterPlace.ts) */
export const requestNotes = async (season: string, text: string): Promise<TTalkNotes> =>
  (await axios.post(`${process.env.REACT_APP_SERVER_URL}/api/ai/talk-notes`, { season, text }, { withCredentials: true })).data;
