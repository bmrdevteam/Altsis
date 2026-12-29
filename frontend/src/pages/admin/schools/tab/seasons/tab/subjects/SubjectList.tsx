/** 교과목 목록. PC는 표 안에서 바로 고치고, 휴대폰은 줄을 눌러 창에서 고친다. */
import { DragEvent, KeyboardEvent, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { PanelButton, panelStyle } from "components/panel/Panel";
import { TEditorProps, TRow, useDraft } from "./subjectRows";
import style from "./subjects.module.scss";

type Props = TEditorProps & {
  rows: TRow[];
  narrow: boolean;
  /** 고치는 줄. 새 줄은 -1 */
  editing: number | null;
  onEdit: (index: number) => void;
  onPickItem: (label: string) => void;
  onMove?: (from: number, to: number) => void;
  onRemove?: (index: number) => void;
};

type RowEditorProps = TEditorProps & { row?: TRow; onRemove?: () => void };

const RowEditor = ({ row, heads, labels, fixed, busy, onSave, onCancel, onRemove }: RowEditorProps) => {
  const { draft, setCell, setValue, ready } = useDraft(row, heads.length);
  const save = () => ready && !busy && onSave(draft);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") save();
    if (event.key !== "Escape") return;
    event.preventDefault(); // 학기 창은 닫지 않고 고치기만 그만둔다
    onCancel();
  };
  return (
    <tr className={style.editing}>
      <td />
      {heads.map((head, i) => (
        <td key={head}>
          {fixed ? (
            <b>{draft.cells[i]}</b>
          ) : (
            <input className={panelStyle.input} aria-label={head} value={draft.cells[i]} autoFocus={i === 0} onChange={(e) => setCell(i, e.target.value)} onKeyDown={onKeyDown} />
          )}
        </td>
      ))}
      {labels.map((label, i) => (
        <td key={label}>
          <input className={panelStyle.input} aria-label={label} value={draft.values[label] ?? ""} autoFocus={fixed && i === 0} onChange={(e) => setValue(label, e.target.value)} onKeyDown={onKeyDown} />
        </td>
      ))}
      <td className={style.act}>
        <span>
          {onRemove && (
            <PanelButton kind="danger" disabled={busy} onClick={onRemove}>
              {i18n.t("admin:c.delete")}
            </PanelButton>
          )}
          <PanelButton onClick={onCancel}>{i18n.t("admin:c.cancel")}</PanelButton>
          <PanelButton kind="primary" disabled={!ready || busy} onClick={save}>
            {i18n.t("common:action.save")}
          </PanelButton>
        </span>
      </td>
    </tr>
  );
};

const SubjectList = ({ rows, narrow, editing, onEdit, onPickItem, onMove, onRemove, ...editor }: Props) => {
  const { heads, labels } = editor;
  const last = heads.length - 1;
  const [dragged, setDragged] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  if (narrow) {
    return (
      <>
        {labels.length > 0 && (
          <div className={style.chips}>
            {labels.map((label) => (
              <PanelButton key={label} onClick={() => onPickItem(label)}>
                {label}
              </PanelButton>
            ))}
          </div>
        )}
        <ul className={style.cards}>
          {rows.map(({ cells, values }, index) => (
            <li key={index}>
              <button type="button" onClick={() => onEdit(index)}>
                <span>
                  <b>{cells[last] || cells.find(Boolean)}</b>
                  {last > 0 && <small>{cells.slice(0, last).filter(Boolean).join(" · ")}</small>}
                  {labels.some((label) => values[label]) && <small>{labels.map((label) => values[label]).filter(Boolean).join(" · ")}</small>}
                </span>
                <Svg type="chevronRight" width="20px" height="20px" />
              </button>
            </li>
          ))}
        </ul>
      </>
    );
  }

  const drop = (event: DragEvent, to: number) => {
    event.preventDefault();
    if (dragged !== null) onMove?.(dragged, to);
    setDragged(null);
    setOver(null);
  };

  return (
    <div className={style.frame}>
      <table className={style.table}>
        <thead>
          <tr>
            <th className={style.order}>{i18n.t("admin:schools.order")}</th>
            {heads.map((head) => (
              <th key={head}>{head}</th>
            ))}
            {labels.map((label) => (
              <th key={label}>
                <button type="button" onClick={() => onPickItem(label)}>
                  {label}
                  <Svg type="edit" width="14px" height="14px" />
                </button>
              </th>
            ))}
            <th className={style.act} />
          </tr>
        </thead>
        <tbody>
          {editing === -1 && <RowEditor {...editor} />}
          {rows.map((row, index) =>
            index === editing ? (
              <RowEditor key={index} {...editor} row={row} onRemove={onRemove && (() => onRemove(index))} />
            ) : (
              <tr
                key={index}
                className={over === index && dragged !== null ? style.over : undefined}
                onDragOver={(event) => {
                  if (dragged === null) return;
                  event.preventDefault();
                  setOver(index);
                }}
                onDrop={(event) => drop(event, index)}
              >
                <td className={style.order}>
                  {onMove ? (
                    <button
                      type="button"
                      draggable
                      aria-label={i18n.t("admin:seasons.subject.move", { n: index + 1 })}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", `${index}`);
                        setDragged(index);
                      }}
                      onDragEnd={() => setDragged(null)}
                      onKeyDown={(event) => {
                        const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
                        if (!step) return;
                        event.preventDefault();
                        onMove(index, index + step);
                      }}
                    >
                      {index + 1}
                      <Svg type="dragIndicator" width="16px" height="16px" />
                    </button>
                  ) : (
                    index + 1
                  )}
                </td>
                {row.cells.map((cell, i) => (
                  <td key={i}>{i === last ? <b>{cell}</b> : cell}</td>
                ))}
                {labels.map((label) => (
                  <td key={label}>{row.values[label]}</td>
                ))}
                <td className={style.act}>
                  <PanelButton onClick={() => onEdit(index)}>{i18n.t("admin:c.edit")}</PanelButton>
                </td>
              </tr>
            )
          )}
        </tbody>
      </table>
    </div>
  );
};

export default SubjectList;
