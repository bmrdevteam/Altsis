import React from "react";
import style from "../editor.module.scss";
import { dividerStyle } from "../functions/paperLook";
import useEditorStore from "../store/useEditorStore";
import { DividerBlockData } from "../types";

type Props = { blockId: string; index: number };

const DividerBlock = ({ index }: Props) => {
  const data = useEditorStore((s) => s.blocks[index]?.data) as DividerBlockData | undefined;
  return (
    <div className={`${style.block} ${style.line}`} contentEditable={false}>
      <div className={style.line} style={dividerStyle(data)}></div>
    </div>
  );
};

export default React.memo(DividerBlock);
