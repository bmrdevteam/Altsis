import { ComponentProps } from "react";
import EditorRibbon from "../EditorRibbon";

const nothing = () => undefined;
const INSERT = { openImage: nothing, openLink: nothing, openYouTube: nothing, openMath: nothing, insertCanvas: nothing };

type Props = Partial<ComponentProps<typeof EditorRibbon>> & Pick<ComponentProps<typeof EditorRibbon>, "editor">;

/** 시험에서 도구 줄만 그린다. 보지 않는 것은 비워 둔다. */
const RibbonFor = (props: Props) => (
  <EditorRibbon fullscreen={false} onToggleFullscreen={nothing} sourceMode={false} onSourceMode={nothing} insert={INSERT} tableOpen={false} onTableOpen={nothing} mention={false} {...props} />
);

export default RibbonFor;
