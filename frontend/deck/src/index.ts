import { installCanvasKerning } from "ieum/apps/slides/src/renderer/canvas-kerning.ts";
import Konva from "konva";
import { saveEditSelection } from "ieum/apps/slides/src/renderer/TextEditOverlay.tsx";
import { makeFrames, makeSoon } from "./frames";

if (typeof window !== "undefined") {
  installCanvasKerning();
  Konva.Util.requestAnimFrame = makeFrames(document, (run) => window.requestAnimationFrame(run), makeSoon());
}

export { Deck, DECK_WIDTH } from "./session";
export { DeckController } from "./controller";
export { DeckStage } from "./DeckStage";
export { DeckThumb } from "./DeckThumb";
export { warmImages } from "./useImages";
/** 도구가 초점을 가져가기 전에 치던 자리를 적어 둔다 */
export const keepSelection = saveEditSelection;
/** 아직 그리지 않은 것까지 지금 그린다. 인쇄는 다음 그리기를 기다려 주지 않는다. */
export const drawNow = () => Konva.stages.forEach((stage) => stage.draw());
