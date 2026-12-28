/** 휴대폰에서 교과목 하나를 고치는 창 */
import i18n from "i18n";
import Panel, { PanelButton, PanelRow, panelStyle } from "components/panel/Panel";
import Popup from "components/popup/Popup";
import { TEditorProps, TRow, useDraft } from "./subjectRows";
import style from "./subjects.module.scss";

type Props = TEditorProps & { row?: TRow; onRemove?: () => void };

const SubjectForm = ({ row, heads, labels, fixed, busy, onSave, onCancel, onRemove }: Props) => {
  const { draft, setCell, setValue, ready } = useDraft(row, heads.length);
  return (
    <Popup setState={onCancel} closeBtn contentScroll title={row?.cells[row.cells.length - 1] || i18n.t("admin:seasons.subject.one")} style={{ width: "100%", maxWidth: "480px" }}>
      <div className={style.formHead}>
        {onRemove && (
          <PanelButton kind="danger" disabled={busy} onClick={onRemove}>
            {i18n.t("admin:c.delete")}
          </PanelButton>
        )}
        <PanelButton kind="primary" disabled={!ready || busy} onClick={() => onSave(draft)}>
          {i18n.t("common:action.save")}
        </PanelButton>
      </div>
      <Panel>
        {heads.map((head, i) => (
          <PanelRow key={head} label={head} htmlFor={`subject-cell-${i}`}>
            {fixed ? (
              <b>{draft.cells[i]}</b>
            ) : (
              <input id={`subject-cell-${i}`} className={panelStyle.input} value={draft.cells[i]} onChange={(e) => setCell(i, e.target.value)} />
            )}
          </PanelRow>
        ))}
      </Panel>
      <>
        {labels.length > 0 && (
          <Panel title={i18n.t("admin:seasons.subject.item")}>
            {labels.map((label, i) => (
              <PanelRow key={label} label={label} htmlFor={`subject-item-${i}`}>
                <input id={`subject-item-${i}`} className={panelStyle.input} value={draft.values[label] ?? ""} onChange={(e) => setValue(label, e.target.value)} />
              </PanelRow>
            ))}
          </Panel>
        )}
      </>
    </Popup>
  );
};

export default SubjectForm;
