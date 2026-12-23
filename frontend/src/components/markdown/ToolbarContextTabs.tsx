import i18n from "i18n";
import style from "./markdown.module.scss";
import type { EditorContext, ToolbarTab } from "./toolbarTab";

type Props = {
  context: EditorContext;
  tab: ToolbarTab;
  onChange: (tab: ToolbarTab) => void;
};

const ToolbarContextTabs = ({ context, tab, onChange }: Props) => {
  const showTable = context !== "image";

  return (
    <div className={style.toolTabs} role="tablist" aria-label={i18n.t("editor:tb.tools")}>
      <button
        type="button"
        role="tab"
        aria-selected={tab === "format"}
        className={tab === "format" ? style.active : ""}
        onClick={() => onChange("format")}
      >
        {i18n.t("editor:tb.tabFormat")}
      </button>
      {showTable && (
        <button
          type="button"
          role="tab"
          aria-selected={tab === "table"}
          className={tab === "table" ? style.active : ""}
          onClick={() => onChange("table")}
        >
          {i18n.t("editor:c.table")}
        </button>
      )}
      {context === "image" && (
        <button
          type="button"
          role="tab"
          aria-selected={tab === "image"}
          className={tab === "image" ? style.active : ""}
          onClick={() => onChange("image")}
        >
          {i18n.t("editor:c.image")}
        </button>
      )}
    </div>
  );
};

export default ToolbarContextTabs;
