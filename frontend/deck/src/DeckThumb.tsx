import type { RenderSlide } from "@genoffice/pptx-render";
import { SlideThumb } from "ieum/apps/slides/src/renderer/SlideThumb.tsx";
import { memo } from "react";
import { useImages } from "./useImages";

/** 고치지 않는 한 쪽. 목록과 읽는 화면, 발표 화면이 쓴다. */
export const DeckThumb = memo(({ slide, width }: { slide: RenderSlide; width: number }) => (
  <SlideThumb slide={slide} images={useImages(slide)} width={width} />
));
DeckThumb.displayName = "DeckThumb";
