/** 표 위의 한 줄: 항목 이름을 더하거나 고치고, 교과목 머리글을 고친다. */
import { FormEvent, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { PanelButton, panelStyle } from "components/panel/Panel";
import { isItemLabel } from "utils/subjectItems";
import style from "./subjects.module.scss";

type Props = {
  kind: "add" | "item" | "header";
  name: string;
  busy: boolean;
  onSave: (name: string) => void;
  onRemove?: () => void;
  /** 없으면 닫을 수 없다(머리글을 정해야 교과목을 넣는다) */
  onClose?: () => void;
};

const NameBar = ({ kind, name, busy, onSave, onRemove, onClose }: Props) => {
  const [text, setText] = useState(name);
  const next = text.trim();
  const valid = kind === "header" ? next.split("/").every((one) => one.trim()) : isItemLabel(next);
  const title = i18n.t(kind === "header" ? "admin:seasons.subject.header" : "admin:seasons.subject.itemName");

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (valid && !busy) onSave(next);
  };

  return (
    <form className={style.bar} onSubmit={submit}>
      <label htmlFor="subject-name-bar">{title}</label>
      <input
        id="subject-name-bar"
        className={panelStyle.input}
        value={text}
        placeholder={i18n.t(kind === "header" ? "admin:seasons.subject.headerPh" : "admin:seasons.subject.itemPh")}
        autoFocus={onClose !== undefined}
        onChange={(event) => setText(event.target.value)}
      />
      <PanelButton type="submit" kind="primary" disabled={!valid || busy}>
        {i18n.t("common:action.save")}
      </PanelButton>
      {onRemove && (
        <PanelButton kind="danger" disabled={busy} onClick={onRemove}>
          {i18n.t("admin:c.delete")}
        </PanelButton>
      )}
      {onClose && (
        <button type="button" className={style.close} aria-label={i18n.t("admin:seasons.subject.close")} onClick={onClose}>
          <Svg type="x" width="20px" height="20px" />
        </button>
      )}
    </form>
  );
};

export default NameBar;
