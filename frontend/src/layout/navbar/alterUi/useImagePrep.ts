import { useState } from "react";
import type { TAlterPageContext } from "contexts/alterContext";

/** 서버 alter/core/imageWords.js와 같은 표. name은 설정 기록에 저장되는 값이고 화면에는 plainSetupWord로 그린다. */
export const IMAGE_STYLES = [
  { id: "auto", name: "알아서" },
  { id: "photo", name: "사진풍" },
  { id: "illust", name: "삽화" },
  { id: "water", name: "수채화" },
  { id: "icon", name: "아이콘" },
] as const;
export const IMAGE_RATIOS = [
  { id: "auto", name: "알아서" },
  { id: "wide", name: "가로" },
  { id: "tall", name: "세로" },
  { id: "square", name: "정사각형" },
] as const;
export const IMAGE_USES = [
  { id: "auto", name: "알아서" },
  { id: "deck", name: "발표" },
  { id: "notice", name: "안내문" },
  { id: "poster", name: "포스터" },
  { id: "lesson", name: "수업 자료" },
] as const;

const AUTO = "auto";
const PAGE_CHARS = 1200;
const nameOf = (list: readonly { id: string; name: string }[], id: string) => (id === AUTO ? "" : list.find((one) => one.id === id)?.name || "");

type TPageItem = { lines?: string[] | null; rows?: string[][] | null };
/** 지금 보는 쪽의 글. 「이 쪽에 어울리는 그림」이 무엇을 말하는지 안다. */
const wordsOnPage = (page: TAlterPageContext | null) => {
  const view = page?.getDeckView?.();
  const items = (view?.pages[view.page] as { items?: TPageItem[] } | undefined)?.items || [];
  return items.flatMap(({ lines, rows }) => lines || rows?.flat() || []).filter(Boolean).join("\n").slice(0, PAGE_CHARS);
};

/** 이미지 스킬의 설정. 요청에 실을 값과 설정 카드에 남길 글을 함께 준다. */
const useImagePrep = () => {
  const [look, setLook] = useState<string>(AUTO);
  const [ratio, setRatio] = useState<string>(AUTO);
  const [use, setUse] = useState<string>(AUTO);
  const said = { style: nameOf(IMAGE_STYLES, look), ratio: nameOf(IMAGE_RATIOS, ratio), use: nameOf(IMAGE_USES, use) };
  return {
    look,
    setLook,
    ratio,
    setRatio,
    use,
    setUse,
    said,
    get parts() {
      return [said.style, said.ratio, said.use].filter(Boolean);
    },
    /** 요청에 싣는 화면 문맥. again은 「다시 그리기」(같은 설명으로 카드만 다시) */
    context: (page: TAlterPageContext | null, again = false) => ({
      pageType: page?.pageType || "general",
      label: page?.label || "",
      boardId: page?.boardId || "",
      boardName: page?.boardName || "",
      ...(again ? { imageAgain: true } : { imageStyle: look, imageRatio: ratio, imageUse: use, imagePage: wordsOnPage(page) }),
    }),
  };
};

export type TImagePrep = ReturnType<typeof useImagePrep>;
export default useImagePrep;
