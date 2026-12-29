import type { TAppSample } from "../../types";
import { bingo } from "./bingo";
import { board } from "./board";
import { cards } from "./cards";
import { chart } from "./chart";
import { lab } from "./lab";
import { memory } from "./memory";
import { picker } from "./picker";
import { quiz } from "./quiz";
import { score } from "./score";
import { seats } from "./seats";
import { story } from "./story";
import { teams } from "./teams";
import { timeline } from "./timeline";
import { timer } from "./timer";
import { today } from "./today";
import { vote } from "./vote";

/** 웹앱. 고르는 창에 이 차례로 나온다: 수업 진행, 퀴즈와 놀이, 탐구와 익힘, 학급 살림 */
export const APPS: TAppSample[] = [
  timer, picker, teams, vote, score,
  quiz, board, bingo, memory, story,
  cards, lab, chart, timeline,
  today, seats,
];
