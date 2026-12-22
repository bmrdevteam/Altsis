/**
 * 자료 종류마다의 색(#2386). 필터 칩과 목록 줄의 아이콘이 같은 색을 쓰게 한곳에 둔다.
 * 색 자체는 보드 필터 칩의 색 묶음(boards.module.scss의 filterChipTone*)을 그대로 쓴다.
 */
import bStyle from "pages/boards/boards.module.scss";
import { TKindFilter } from "./materialView";

export const KIND_TONES: Record<TKindFilter, string> = {
  all: bStyle.filterChipToneAll,
  response: bStyle.filterChipToneOptional,
  file: bStyle.filterChipToneAll,
  image: bStyle.filterChipToneScheduled,
  pdf: bStyle.filterChipTonePending,
  doc: bStyle.filterChipToneDraft,
  sheet: bStyle.filterChipToneSubmitted,
  slide: bStyle.filterChipToneApproval,
  other: bStyle.filterChipToneClosed,
};
