import i18n from "i18n";
import React, { useCallback } from "react";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";
import { ParagraphBlockData } from "../types";
import RichTextField from "../richText/RichTextField";

type Props = { blockId: string; index: number };

const ParagraphBlock = (props: Props) => {
  const block = useEditorStore((s) => s.blocks[props.index]);
  const mode = useEditorStore((s) => s.mode);
  const externalRevision = useEditorStore((s) => s.externalRevision);

  const data = block?.data as ParagraphBlockData | undefined;

  const handleChange = useCallback(
    (html: string) => {
      useEditorStore.setState((state) => {
        const b = state.blocks[props.index];
        if (b) {
          (b.data as ParagraphBlockData).text = html;
        }
      });
      useEditorStore.getState().markDirty();
    },
    [props.index]
  );

  const handleBlur = useCallback(() => {
    useEditorStore.getState().saveSnapshot();
  }, []);

  if (!block) return null;

  return (
    <div className={style.block} style={{ display: "flex", alignItems: "center" }}>
      <RichTextField
        html={data?.text || ""}
        editable={mode === "edit"}
        externalRevision={externalRevision}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder={i18n.t("editor:form.input")}
        wrapperStyle={{
          fontSize: data?.fontSize,
          textAlign: data?.textAlign,
          fontWeight: data?.fontWeight,
          fontFamily: data?.fontFamily,
          color: data?.color,
          width: "100%",
          outline: "none",
        }}
      />
    </div>
  );
};

export default React.memo(ParagraphBlock);
