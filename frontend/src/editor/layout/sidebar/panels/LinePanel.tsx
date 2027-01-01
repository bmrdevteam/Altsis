/** 구분선의 굵기와 색, 종이 테두리의 모양과 색 */
import i18n from "i18n";
import style from "../../../editor.module.scss";
import { FRAME_COLOR } from "../../../functions/paperLook";
import useEditorStore from "../../../store/useEditorStore";
import { DividerBlockData, FrameBlockData } from "../../../types";
import Menu from "../Menu";
import SubSection from "../SubSection";

const LINES = ["double", "solid", "none"] as const;
const LINE_NAME = { double: "editor:frame.double", solid: "editor:frame.solid", none: "editor:frame.none" } as const;

const LinePanel = () => {
  const block = useEditorStore((s) => s.blocks.find((one) => one.id === s.selectedBlockId));
  const updateBlockData = useEditorStore((s) => s.updateBlockData);
  if (block?.type !== "divider" && block?.type !== "frame") return null;
  const isFrame = block.type === "frame";
  const frame = (block.data || {}) as FrameBlockData;
  const divider = (block.data || {}) as DividerBlockData;
  const set = (data: FrameBlockData | DividerBlockData) => updateBlockData(block.id, data);

  return (
    <Menu name={isFrame ? i18n.t("editor:frame.name") : i18n.t("editor:c.divider")}>
      <SubSection label={i18n.t("editor:cell.line")}>
      <div className={style.grid_item}>
        <label htmlFor="line-look">{isFrame ? i18n.t("editor:cell.line") : i18n.t("editor:panel.weight")}</label>
        {isFrame ? (
          <select id="line-look" value={frame.line || "double"} onChange={(e) => set({ line: e.target.value as FrameBlockData["line"] })}>
            {LINES.map((line) => (
              <option key={line} value={line}>
                {i18n.t(LINE_NAME[line])}
              </option>
            ))}
          </select>
        ) : (
          <input id="line-look" type="number" min={1} max={10} value={divider.thickness || 1} onChange={(e) => set({ thickness: Math.min(10, Math.max(1, parseInt(e.target.value) || 1)) })} />
        )}
      </div>
      <div className={style.grid_item}>
        <label htmlFor="line-color">{i18n.t("editor:border.color")}</label>
        <input id="line-color" type="color" value={(isFrame ? frame : divider).color || (isFrame ? FRAME_COLOR : "#e1e1e1")} onChange={(e) => set({ color: e.target.value })} />
      </div>
      </SubSection>
    </Menu>
  );
};

export default LinePanel;
