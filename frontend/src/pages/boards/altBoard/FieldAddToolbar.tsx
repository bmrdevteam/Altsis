/** 양식 옆에 늘 떠 있는, 누르면 그 항목을 더하는 단추 줄 */
import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import FormIcon from "./FormIcon";
import { DEPOSIT_ICON } from "./deposit/depositAccount";
import { fieldTypeLabel } from "./formFieldLabel";
import { FIELD_TYPE_ICONS } from "./formBuilderPresets";
import style from "./altBoard.module.scss";
import type { FormIconName } from "./formIcons";
import type { TAltFormFieldType } from "types/altForm";

type Props = {
  canAddAiChat: boolean;
  onAdd: (type: TAltFormFieldType) => void;
  onAddCanvas: () => void;
  onAddDeposit: () => void;
};
type Tool = { icon: FormIconName; name: string; add: () => void };

const FieldAddToolbar = ({ canAddAiChat, onAdd, onAddCanvas, onAddDeposit }: Props) => {
  const { t } = useTranslation("forms");
  const field = (type: TAltFormFieldType, name = fieldTypeLabel(type)): Tool => ({ icon: FIELD_TYPE_ICONS[type], name, add: () => onAdd(type) });

  const groups: Tool[][] = [
    [field("text"), field("textarea")],
    [field("radio"), field("multiSelect"), field("select")],
    [
      field("content"),
      field("docResponse"),
      ...(canAddAiChat ? [field("aiChat")] : []),
      { icon: "code_blocks", name: t("builder.canvas"), add: onAddCanvas },
      field("date"),
    ],
    [
      field("approval"),
      field("signature"),
      field("drawing"),
      field("location", t("builder.add.location")),
      { icon: DEPOSIT_ICON, name: t("deposit.label"), add: onAddDeposit },
    ],
  ];

  const button = ({ icon, name, add }: Tool, title = name, className = style.toolbarBtn) => (
    <button key={name} type="button" className={className} onMouseDown={(e) => e.preventDefault()} onClick={add} title={title} aria-label={name}>
      <FormIcon name={icon} size={22} />
    </button>
  );

  return (
    <div className={style.fieldAddToolbar} data-field-toolbar>
      {button({ icon: "add", name: t("builder.add.aria"), add: () => onAdd("text") }, t("builder.add.default"), `${style.toolbarBtn} ${style.toolbarBtnPrimary}`)}
      {groups.map((tools, i) => (
        <Fragment key={i}>
          <div className={style.toolbarDivider} />
          {tools.map((tool) => button(tool))}
        </Fragment>
      ))}
    </div>
  );
};

export default FieldAddToolbar;
