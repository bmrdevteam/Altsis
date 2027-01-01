/** 받아쓴 글을 회의록으로 정리해 달라고 한다(backend routes/voiceMinutesHandler.js). 소리는 가지 않고 글만 간다. */
import i18n from "i18n";
import axios from "axios";

export type TMinutes = {
  agenda: string[];
  decisions: string[];
  todos: { task: string; who: string; due: string }[];
};

/** 회의록에 적는 이름 */
export type TMinutesWord = "agenda" | "decisions" | "todos" | "task" | "who" | "due" | "said";
export const minutesWord = (name: TMinutesWord): string => i18n.t(`common:voice.minutesDoc.${name}` as const);

/** @param season Alter가 일하는 곳(utils/alterPlace.ts) */
export const requestMinutes = async (season: string, text: string): Promise<TMinutes> =>
  (await axios.post(`${process.env.REACT_APP_SERVER_URL}/api/ai/voice-minutes`, { season, text }, { withCredentials: true })).data;
