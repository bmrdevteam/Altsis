/** 승인된 응답을 학생 기록에 한 줄씩 넣는 창. 넣기 전에 표에서 고칠 수 있다. */
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import { ROW_ID } from "pages/archive/archiveChanges";
import { overLimitsOf } from "pages/archive/archiveLimits";
import { cellText } from "pages/archive/archiveText";
import type { TAltForm } from "types/altForm";
import type { TAltSheetRow } from "types/altSheet";
import type { TSchoolFormArchiveItem } from "types/schools";
import { accountLocal } from "utils/accountStorage";
import frame from "../sheetFrame.module.scss";
import {
  bestItem,
  cellsOf,
  fillable,
  GRADE,
  isSettled,
  matchColumns,
  sourceFields,
  TCells,
  TColumns,
} from "./recordRows";
import style from "./record.module.scss";
import RecordCell from "./RecordCell";
import useRecordRows, { TEntry } from "./useRecordRows";

type Props = {
  form: TAltForm;
  row: TAltSheetRow;
  items: TSchoolFormArchiveItem[];
  loadAll: () => Promise<TAltSheetRow[] | null>;
  onClose: () => void;
};

/** 고른 항목과 칸의 짝을 활동마다 기억한다 */
type TRemembered = { label?: string; columns?: Record<string, TColumns> };
const memoryKey = (formId: string) => `recordColumns:${formId}`;
const remembered = (formId: string): TRemembered => {
  try {
    return JSON.parse(accountLocal.getItem(memoryKey(formId)) || "{}") ?? {};
  } catch {
    return {};
  }
};

const RecordPopup = ({ form, row, items, loadAll, onClose }: Props) => {
  const { t } = useTranslation("forms");
  const gradeName = t("record.grade");
  const [memory, setMemory] = useState(() => remembered(form._id));
  const item =
    items.find((one) => one.label === memory.label) ??
    bestItem(items, form, gradeName);
  const columns = useMemo(
    () =>
      item
        ? matchColumns(item, form, gradeName, memory.columns?.[item.label])
        : {},
    [item, form, gradeName, memory],
  );
  const [whole, setWhole] = useState(false);
  const [all, setAll] = useState<TAltSheetRow[] | null>(null);
  const one = useMemo(() => [row], [row]);
  const { entries, students, ready, save, choose } = useRecordRows(
    form,
    whole ? all : one,
    item,
  );
  const [edits, setEdits] = useState<Record<string, TCells>>({});
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  /** 「모두」를 처음 누를 때 목록의 응답을 본문까지 읽는다 */
  const showRange = async (many: boolean) => {
    setWhole(many);
    if (!many || all) return;
    const rows = await loadAll().catch(() => null);
    // 읽지 못했으면 「넣을 응답이 없다」로 보이지 않게 한 건으로 돌아간다
    if (!rows) return setWhole(false);
    setAll(rows.filter((one) => isSettled(form, one)));
  };

  const remember = (next: TRemembered) => {
    setMemory(next);
    accountLocal.setItem(memoryKey(form._id), JSON.stringify(next));
  };
  const cells = (entry: TEntry): TCells => ({
    ...(item ? cellsOf(item, columns, form, entry.row, entry.student) : {}),
    ...edits[entry.row._id],
  });
  const fields = item?.fields.filter(fillable) ?? [];
  const waiting = entries.filter(
    (entry) =>
      !entry.done &&
      entry.student &&
      entry.loaded?.archiveId &&
      !(whole && left.has(entry.row._id)),
  );
  const usable = waiting.filter(
    (entry) =>
      Object.values(cells(entry)).some((text) => text.trim()) &&
      overLimitsOf(cells(entry), fields).length === 0,
  );

  const put = async () => {
    setBusy(true);
    await save(usable.map((entry) => ({ entry, cells: cells(entry) })));
    setBusy(false);
  };

  const toggle = (rowId: string) =>
    setLeft((prev) => {
      const next = new Set(prev);
      if (!next.delete(rowId)) next.add(rowId);
      return next;
    });

  const single = !whole ? entries[0] : undefined;
  const before = (single?.loaded?.rows ?? []).filter(
    (saved) => saved[ROW_ID] !== row._id,
  );

  return (
    <Popup
      setState={onClose}
      title={t("record.open")}
      closeBtn
      contentScroll
      style={{ width: "min(1080px, calc(100vw - 32px))" }}
    >
      <div className={style.window}>
        <div className={style.bar}>
          <select
            aria-label={t("record.item")}
            value={item?.label ?? ""}
            disabled={busy}
            onChange={(e) => {
              setEdits({});
              remember({ ...memory, label: e.target.value });
            }}
          >
            {items.map(({ label }) => (
              <option key={label} value={label}>
                {label}
              </option>
            ))}
          </select>
          <div
            className={frame.tabs}
            role="group"
            aria-label={t("record.range")}
          >
            {[false, true].map((many) => (
              <button
                key={String(many)}
                type="button"
                className={frame.tab}
                aria-pressed={whole === many}
                disabled={busy}
                onClick={() => showRange(many)}
              >
                {t(many ? "record.all" : "record.one")}
              </button>
            ))}
          </div>
          <span className={style.push} />
          <Button
            onClick={put}
            disabled={busy || !ready || usable.length === 0}
          >
            {whole && ready && usable.length > 0
              ? t("record.putMany", { n: usable.length })
              : t("record.put")}
          </Button>
        </div>
        <div className={style.scroll}>
          <table className={style.table} aria-busy={!ready || busy}>
            <thead>
              <tr>
                <th scope="col">{t("record.student")}</th>
                {fields.map(({ label }) => (
                  <th scope="col" key={label}>
                    {label}
                    <select
                      aria-label={t("record.source", { label })}
                      value={columns[label]}
                      disabled={busy || !item}
                      onChange={(e) =>
                        item &&
                        remember({
                          label: item.label,
                          columns: {
                            ...memory.columns,
                            [item.label]: {
                              ...columns,
                              [label]: e.target.value,
                            },
                          },
                        })
                      }
                    >
                      <option value="">{t("record.none")}</option>
                      <option value={GRADE}>{gradeName}</option>
                      {sourceFields(form).map((field) => (
                        <option key={field._id} value={field._id}>
                          {field.label}
                        </option>
                      ))}
                    </select>
                  </th>
                ))}
                <th scope="col">{t("record.state")}</th>
              </tr>
            </thead>
            <tbody>
              {before.map((saved, index) => (
                <tr key={saved[ROW_ID] ?? index}>
                  <td>{single?.student?.userName}</td>
                  {fields.map(({ label }) => (
                    <td key={label}>{cellText(saved[label])}</td>
                  ))}
                  <td />
                </tr>
              ))}
              {entries.map((entry) => {
                const values = cells(entry);
                const over = new Set(
                  overLimitsOf(values, fields).map(({ field }) => field),
                );
                const kept = entry.loaded?.rows.find(
                  (saved) => saved[ROW_ID] === entry.row._id,
                );
                return (
                  <tr
                    key={entry.row._id}
                    data-new={
                      entry.done || (whole && left.has(entry.row._id))
                        ? undefined
                        : ""
                    }
                  >
                    <td>
                      {entry.student && (!entry.asks || entry.done) ? (
                        <label className={style.person}>
                          {whole && !entry.done && (
                            <input
                              type="checkbox"
                              checked={!left.has(entry.row._id)}
                              disabled={busy}
                              onChange={() => toggle(entry.row._id)}
                            />
                          )}
                          <span>
                            {entry.student.userName}{" "}
                            <small>{entry.student.userId}</small>
                          </span>
                        </label>
                      ) : (
                        <select
                          aria-label={t("record.student")}
                          value={entry.student?._id ?? ""}
                          disabled={busy}
                          onChange={(e) =>
                            choose(entry.row._id, e.target.value)
                          }
                        >
                          <option value="">{t("record.pickStudent")}</option>
                          {students.map((one) => (
                            <option key={one._id} value={one._id}>
                              {one.userName} ({one.userId})
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    {fields.map((field) => (
                      <td key={field.label}>
                        {kept ? (
                          cellText(kept[field.label])
                        ) : (
                          <RecordCell
                            field={field}
                            value={values[field.label] ?? ""}
                            over={over.has(field.label)}
                            disabled={busy}
                            onChange={(text) =>
                              setEdits((prev) => ({
                                ...prev,
                                [entry.row._id]: {
                                  ...prev[entry.row._id],
                                  [field.label]: text,
                                },
                              }))
                            }
                          />
                        )}
                      </td>
                    ))}
                    <td
                      className={style.state}
                      role={entry.error ? "alert" : undefined}
                      data-error={entry.error ? "" : undefined}
                    >
                      {entry.error ?? (entry.done ? t("record.done") : "")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {ready && entries.length === 0 && (
            <p className={style.empty}>{t("record.nothing")}</p>
          )}
        </div>
      </div>
    </Popup>
  );
};

export default RecordPopup;
