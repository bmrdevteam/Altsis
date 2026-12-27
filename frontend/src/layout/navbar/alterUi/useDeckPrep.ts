import { useState } from "react";
import type { TAlterPageContext } from "contexts/alterContext";
import { usePicturesEnabled } from "hooks/usePictureAPI";
import useLookPrep from "./useLookPrep";

export type TDeckMode = "layout" | "free";
export const DECK_MOOD_MAX = 60;
/** 설정 기록에 저장되는 값(서버 services/alterSetup.js가 허용하는 글). 화면에는 plainSetupWord로 그린다. */
const MODE_VALUE: Record<TDeckMode, string> = { layout: "짜임", free: "자유" };
const PICTURES_VALUE = { on: "그림 찾기", off: "그림 없이" };

/** 발표 초안의 설정. 요청에 실을 값과 설정 카드에 남길 글을 함께 준다. */
const useDeckPrep = (showing: boolean) => {
  const [mode, setMode] = useState<TDeckMode>("layout");
  const [mood, setMood] = useState("");
  const [pictures, setPictures] = useState(true);
  const look = useLookPrep();
  const canFind = usePicturesEnabled(showing);
  const asked = mood.trim().slice(0, DECK_MOOD_MAX);
  const said = { mode: MODE_VALUE[mode], mood: asked, pictures: canFind ? PICTURES_VALUE[pictures ? "on" : "off"] : "" };
  /** 「자유」는 쪽마다 AI가 그려 스타일을 입히지 않는다 */
  const styled = mode === "layout";
  return {
    look,
    styled,
    mode,
    setMode,
    mood,
    setMood,
    pictures,
    setPictures,
    /** 그림 찾기를 쓸 수 있는 학교인가 */
    canFind,
    said,
    /** 설정 기록에 남길 스타일. 스타일을 입히지 않는 디자인이면 빈 글 */
    get saidLook() {
      return styled ? look.said : "";
    },
    get parts() {
      return [said.mode, styled ? look.said : "", asked, said.pictures].filter(Boolean);
    },
    /** 요청에 싣는 화면 문맥 */
    context: (page: TAlterPageContext | null) => ({
      pageType: "deck",
      deckOpen: !!page?.applyDeckDraft,
      label: page?.label || "",
      boardId: page?.boardId || "",
      boardName: page?.boardName || "",
      deckMode: mode,
      deckLook: styled ? look.sent : "plain",
      deckMood: asked,
      deckPictures: pictures,
      deckView: page?.getDeckView?.() ?? null,
    }),
  };
};

export type TDeckPrep = ReturnType<typeof useDeckPrep>;
export default useDeckPrep;
