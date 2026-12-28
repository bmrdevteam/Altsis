/**
 * 학기의 교과목. 이름 옆에 항목(다국어 이름 등)을 더해 출력 양식에서 골라 쓴다.
 * 교과목은 학기에, 항목은 학교에 저장한다. 같은 이름의 교과목은 어느 학기에서나 항목 값이 같다.
 */
import { useEffect, useState } from "react";
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { PanelButton, Segmented } from "components/panel/Panel";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import useNarrow from "hooks/useNarrow";
import useSubjectItemsAPI from "hooks/useSubjectItemsAPI";
import type { TSubjectItems, TSubjectItemsPatch, TSubjects } from "types/subjectItems";
import { columnNames, itemName, itemValuesOf, namesForNewLabels, NO_ITEMS } from "utils/subjectItems";
import NameBar from "./NameBar";
import SubjectForm from "./SubjectForm";
import SubjectList from "./SubjectList";
import SubjectSheet from "./SubjectSheet";
import type { TDraft, TRow } from "./subjectRows";
import style from "./subjects.module.scss";

type Props = { _id: string };

/** 표 위에 열린 줄: 새 항목, 항목 고치기, 머리글 */
type TBar = { kind: "add" } | { kind: "item"; label: string } | { kind: "header" };

const Subjects = ({ _id }: Props) => {
  const { SeasonAPI } = useAPIv2();
  const { RSubjectItems, USubjectItems } = useSubjectItemsAPI();
  const narrow = useNarrow();

  const [school, setSchool] = useState("");
  const [subjects, setSubjects] = useState<TSubjects>({ label: [], data: [] });
  const [items, setItems] = useState<TSubjectItems>(NO_ITEMS);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [column, setColumn] = useState<number | null>(null);
  const [bar, setBar] = useState<TBar | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  /** 고치는 줄의 번호. 새 교과목은 -1 */
  const [editing, setEditing] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { season } = await SeasonAPI.RSeason({ params: { _id } });
      const loadedItems = await RSubjectItems(season.school);
      if (!alive) return;
      setSchool(season.school);
      setSubjects({ label: season.subjects?.label ?? [], data: season.subjects?.data ?? [] });
      setItems(loadedItems);
      setLoaded(true);
    };
    load().catch(ALERT_ERROR);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [_id]);

  const { label, data } = subjects;
  const last = label.length - 1;
  const shown = column ?? last;
  const whole = shown === last;
  const valuesOf = itemValuesOf(items, label[shown] ?? "");
  const rows: TRow[] = whole
    ? data.map((cells) => ({ cells: label.map((_l, i) => cells[i] ?? ""), values: valuesOf(cells[last] ?? "") }))
    : columnNames(data, shown).map((name) => ({ cells: [name], values: valuesOf(name) }));

  /** 저장이 되면 true. 항목을 먼저 저장한다: 교과목 저장이 실패해도 남는 것은 아직 안 쓰는 값뿐이다. */
  const save = async (next: { subjects?: TSubjects; items?: TSubjectItemsPatch }) => {
    setBusy(true);
    try {
      if (next.items) setItems(await USubjectItems(school, next.items));
      if (next.subjects) {
        const { season } = await SeasonAPI.USeasonSubjects({ params: { _id }, data: next.subjects });
        setSubjects(season.subjects);
      }
      return true;
    } catch (err) {
      ALERT_ERROR(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveRow = async ({ cells, values }: TDraft) => {
    const trimmed = cells.map((cell) => cell.trim());
    const name = trimmed[trimmed.length - 1];
    const nextItems = name && items.labels.length > 0 ? { names: [itemName(label[shown], name, values)] } : undefined;
    const nextData = editing === -1 ? [...data, trimmed] : data.map((row, i) => (i === editing ? trimmed : row));
    if (await save({ items: nextItems, subjects: whole ? { label, data: nextData } : undefined })) setEditing(null);
  };

  const removeRow = async (index: number) => {
    if (!window.confirm(i18n.t("common:ui.table.deleteConfirm"))) return;
    if (await save({ subjects: { label, data: data.filter((_row, i) => i !== index) } })) setEditing(null);
  };

  const moveRow = (from: number, to: number) => {
    if (to < 0 || to >= data.length || from === to) return;
    const next = data.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    save({ subjects: { label, data: next } });
  };

  const saveBar = async (bar: TBar, text: string) => {
    if (bar.kind === "header") {
      const next = text.split("/").map((one) => one.trim());
      // 머리글 칸이 줄면 그 칸의 값이 사라지니 몇 개인지 묻는다(#2565)
      const lost = data.reduce((n, row) => n + row.slice(next.length).filter((v) => `${v ?? ""}`.trim()).length, 0);
      if (lost > 0 && !window.confirm(i18n.t(lost === 1 ? "admin:seasons.subject.lostConfirmOne" : "admin:seasons.subject.lostConfirmMany", { n: lost }))) return;
      const names = namesForNewLabels(items, label, next);
      const nextData = data.map((row) => next.map((_l, i) => row[i] ?? ""));
      if (!(await save({ items: names.length ? { names } : undefined, subjects: { label: next, data: nextData } }))) return;
      setColumn(null);
    } else if (items.labels.includes(text) && !(bar.kind === "item" && bar.label === text)) {
      alert(i18n.t("admin:seasons.subject.itemExists", { name: text }));
      return;
    } else {
      const patch = bar.kind === "add" ? { labels: [...items.labels, text] } : { rename: { from: bar.label, to: text } };
      if (bar.kind === "item" && bar.label !== text && !window.confirm(i18n.t("admin:seasons.subject.itemRename", { name: bar.label }))) return;
      if (!(await save({ items: patch }))) return;
    }
    setBar(null);
  };

  const removeItem = async (name: string) => {
    const n = items.names.filter((one) => one.values.some((v) => v.label === name)).length;
    if (!window.confirm(i18n.t(n === 1 ? "admin:seasons.subject.itemRemoveOne" : "admin:seasons.subject.itemRemoveMany", { name, n }))) return;
    if (await save({ items: { labels: items.labels.filter((one) => one !== name) } })) setBar(null);
  };

  if (!loaded) return null;
  /** 머리글이 없으면 교과목을 넣을 수 없어 머리글부터 묻는다 */
  const shownBar: TBar | null = bar ?? (label.length > 0 ? null : { kind: "header" });
  const heads = whole ? label : [label[shown]];
  const editable = label.length > 0;
  const open = (next: TBar) => {
    setEditing(null);
    setBar(next);
  };
  const editor = {
    heads,
    labels: items.labels,
    fixed: !whole,
    busy,
    onSave: saveRow,
    onCancel: () => setEditing(null),
  };

  return (
    <div className={style.subjects}>
      <div className={style.toolbar}>
        {label.length > 1 && (
          <Segmented
            label={i18n.t("admin:seasons.tab.subjects")}
            value={`${shown}`}
            options={label.map((text, i) => ({ value: `${i}`, label: text })).reverse()}
            onChange={(next) => {
              setEditing(null);
              setColumn(Number(next));
            }}
          />
        )}
        <span className={style.actions}>
          <PanelButton onClick={() => open({ kind: "header" })}>{i18n.t("admin:seasons.subject.header")}</PanelButton>
          <PanelButton onClick={() => setSheetOpen(true)}>{i18n.t("admin:seasons.subject.excel")}</PanelButton>
          <PanelButton disabled={!editable} onClick={() => open({ kind: "add" })}>
            <Svg type="plus" width="16px" height="16px" />
            {i18n.t("admin:seasons.subject.item")}
          </PanelButton>
          <PanelButton
            kind="primary"
            disabled={!editable}
            onClick={() => {
              setColumn(null);
              setBar(null);
              setEditing(-1);
            }}
          >
            <Svg type="plus" width="16px" height="16px" />
            {i18n.t("admin:seasons.subject.one")}
          </PanelButton>
        </span>
      </div>

      {shownBar && (
        <NameBar
          key={shownBar.kind === "item" ? shownBar.label : shownBar.kind}
          kind={shownBar.kind}
          name={{ add: "", header: label.join("/"), item: shownBar.kind === "item" ? shownBar.label : "" }[shownBar.kind]}
          busy={busy}
          onSave={(text) => saveBar(shownBar, text)}
          onRemove={shownBar.kind === "item" ? () => removeItem(shownBar.label) : undefined}
          onClose={editable ? () => setBar(null) : undefined}
        />
      )}

      {editable && (
        <SubjectList
          {...editor}
          rows={rows}
          narrow={narrow}
          editing={narrow ? null : editing}
          onEdit={(index) => {
            setBar(null);
            setEditing(index);
          }}
          onPickItem={(name) => open({ kind: "item", label: name })}
          onMove={whole ? moveRow : undefined}
          onRemove={whole ? removeRow : undefined}
        />
      )}
      {narrow && editing !== null && (
        <SubjectForm {...editor} row={rows[editing]} onRemove={whole && editing >= 0 ? () => removeRow(editing) : undefined} />
      )}
      {sheetOpen && (
        <SubjectSheet
          subjects={subjects}
          items={items}
          busy={busy}
          onClose={() => setSheetOpen(false)}
          onSave={async (next) => {
            const saved = await save({ items: next.labels.length ? { labels: next.labels, names: next.names } : undefined, subjects: next.subjects });
            if (!saved) return;
            setColumn(null);
            setSheetOpen(false);
          }}
        />
      )}
    </div>
  );
};

export default Subjects;
