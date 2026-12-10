import React from "react";
import Svg from "../../../../assets/svg/Svg";
import style from "../../../editor.module.scss";
import useEditorStore from "../../../store/useEditorStore";
import { ADDABLE_BLOCKS, insertBlockAt } from "../../BlockAddMenu";
import Menu from "../Menu";

const BlockPanel = () => {
  const selectedBlockId = useEditorStore((s) => s.selectedBlockId);
  const blockCount = useEditorStore((s) => s.blocks.length);
  const getBlockIndex = useEditorStore((s) => s.getBlockIndex);

  const selectedIndex = selectedBlockId ? getBlockIndex(selectedBlockId) : -1;
  // Below the selected block, or at the end when nothing is selected.
  const insertIndex = selectedIndex >= 0 ? selectedIndex + 1 : blockCount;

  return (
    <Menu name="블록">
      <div className={style.item}>
        <div className={style.add_block}>
          {ADDABLE_BLOCKS.map((b) => (
            <button
              key={b.type}
              type="button"
              className={style.option}
              onClick={() => insertBlockAt(b.type, insertIndex)}
              title={b.label}
              aria-label={`${b.label} 블록 추가`}
            >
              <Svg type={b.icon} />
            </button>
          ))}
        </div>
      </div>
    </Menu>
  );
};

export default BlockPanel;
