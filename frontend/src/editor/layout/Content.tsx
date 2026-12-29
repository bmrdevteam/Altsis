import React from "react";
import Block from "../blocks/Block";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";
import BlockAddMenu from "./BlockAddMenu";

const Content = () => {
  const blocks = useEditorStore((s) => s.blocks);
  const mode = useEditorStore((s) => s.mode);
  const selectBlock = useEditorStore((s) => s.selectBlock);

  const handleContentClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).id === "editorPage") {
      selectBlock(null);
    }
  };

  return (
    <div
      className={`${style.content_container} ${mode === "preview" ? style.preview : ""}`}
    >
      <div
        className={style.page}
        id={"editorPage"}
        onClick={handleContentClick}
      >
        {blocks.map((block, index: number) => (
          <Block key={block.id} blockId={block.id} index={index} />
        ))}
        {mode === "edit" && blocks.length === 0 && (
          <BlockAddMenu insertIndex={0} variant="button" />
        )}
      </div>
      <div className={style.page_background}>
        <div className={style.background}></div>
      </div>
    </div>
  );
};

export default Content;
