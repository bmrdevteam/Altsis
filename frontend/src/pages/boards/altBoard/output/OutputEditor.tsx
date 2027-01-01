/** 활동 만들기의 「출력 양식」 탭: 문서를 쓰고, 문항·결재란·학교 이름을 자리로 꽂는다. */
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import type { Editor } from "@tiptap/react";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import { MarkdownEditor } from "components/markdown";
import {
  OutputApproval,
  OutputField,
} from "components/markdown/extensions/outputNodes";
import type { TActivityOutput, TAltFormField } from "types/altForm";
import { autoOutput } from "utils/activityOutput/autoOutput";
import { approvalMarks } from "utils/activityOutput/fill";
import {
  AUTO_KINDS,
  markedFieldIds,
  markKey,
  readMark,
  TOutputMark,
} from "utils/activityOutput/marks";
import { tableColumns } from "utils/activityOutput/tables";
import ActivityOutputView from "./ActivityOutputView";
import OutputViewSwitch, { TOutputView } from "./OutputViewSwitch";
import { sampleAnswers } from "./sampleAnswers";
import style from "./output.module.scss";

type Props = {
  title: string;
  fields: TAltFormField[];
  value: TActivityOutput | undefined;
  onChange: (output: TActivityOutput | undefined) => void;
  onImageUpload?: (file: File) => Promise<string | null>;
  /** 꽂을 것 목록을 그릴 다른 자리(새 디자인의 왼쪽 목차) */
  paletteHost?: HTMLElement | null;
};

const isStudentField = (field: TAltFormField) =>
  field.type === "userSelect" && field.validation?.people === "student";
const NOT_PLACED = ["aiChat"];
const WITH_BOXES = ["radio", "select", "checkbox", "multiSelect"];

const OutputEditor = ({
  title,
  fields,
  value,
  onChange,
  onImageUpload,
  paletteHost,
}: Props) => {
  const { t, i18n } = useTranslation("forms");
  const korean = i18n.language === "ko";
  const [view, setView] = useState<TOutputView>("answers");
  /** 자동 만들기로 문서를 통째로 바꾸면 편집기를 새로 연다 */
  const [round, setRound] = useState(0);
  const editorRef = useRef<Editor | null>(null);
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  const labelOfMark = (mark: TOutputMark): string | null => {
    if (!("fieldId" in mark)) return t(`output.${mark.kind}`);
    const label = fieldsRef.current.find(
      (field) => field._id === mark.fieldId,
    )?.label;
    if (label === undefined) return null;
    if (mark.kind === "boxes") return t("output.boxes", { label });
    if (mark.kind === "sum") return t("output.sum", { column: mark.column });
    if (mark.kind === "class") return t("output.classOf", { label });
    return mark.kind === "won"
      ? t("output.won", { column: mark.column || label })
      : label;
  };
  const extensions = useMemo(
    () => [
      OutputField.configure({
        missing: t("output.missing"),
        onReady: (editor) => {
          editorRef.current = editor;
        },
        labelOf: (key) => {
          const mark = readMark(key);
          return mark && labelOfMark(mark);
        },
      }),
      OutputApproval.configure({
        missing: t("output.missing"),
        approvalName: t("output.approval"),
        stepsOf: (id) => {
          const field = fieldsRef.current.find((one) => one._id === id);
          return field ? approvalMarks(field, null) : null;
        },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 노드는 fieldsRef로 지금 문항을 읽는다
    [t],
  );

  const make = () => {
    if (value && !window.confirm(t("output.remake"))) return;
    onChange({ content: autoOutput(title, fields) });
    setRound((now) => now + 1);
    setView("answers");
  };
  const remove = () =>
    window.confirm(t("output.removeConfirm")) && onChange(undefined);

  if (!value) {
    return (
      <div className={style.empty}>
        <span>{t("output.empty")}</span>
        <Button onClick={make} disabled={!fields.length}>
          {t("output.make")}
        </Button>
      </div>
    );
  }

  const placed = markedFieldIds(value.content);
  const place = (mark: TOutputMark) => {
    const editor = editorRef.current;
    if (!editor || editor.isDestroyed) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: "outputField",
        attrs: { key: markKey(mark), label: labelOfMark(mark) || "" },
      })
      .run();
  };
  const placeKey = (key: string) => {
    const mark = readMark(key);
    if (mark) place(mark);
  };
  const placeApproval = (fieldId: string) =>
    editorRef.current
      ?.chain()
      .insertContentAt(0, { type: "outputApproval", attrs: { fieldId } })
      .focus()
      .run();
  const item = (mark: TOutputMark, extra = "") => (
    <button
      key={markKey(mark)}
      type="button"
      className={`${style.item} ${extra}`}
      data-placed={
        value.content.includes(`"${markKey(mark)}"`) ? "" : undefined
      }
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => place(mark)}
    >
      {labelOfMark(mark)}
    </button>
  );

  const palette = (
    <div className={`${style.palette} ${paletteHost ? style.inOutline : ""}`}>
      <h4>{t("output.questions")}</h4>
      {fields
        .filter(
          (field) => !NOT_PLACED.includes(field.type) && field.label?.trim(),
        )
        .map((field) =>
          field.type === "approval" ? (
            <button
              key={field._id}
              type="button"
              className={style.item}
              data-placed={placed.has(field._id) ? "" : undefined}
              disabled={placed.has(field._id)}
              onClick={() => placeApproval(field._id)}
            >
              {field.label}
              <Svg type="list_check" width="16px" height="16px" />
            </button>
          ) : (
            [
              item({ kind: "field", fieldId: field._id }),
              korean &&
                field.type === "number" &&
                item({ kind: "won", fieldId: field._id }, style.sub),
              isStudentField(field) &&
                item({ kind: "class", fieldId: field._id }, style.sub),
              WITH_BOXES.includes(field.type) &&
                item({ kind: "boxes", fieldId: field._id }, style.sub),
              field.type === "docResponse" &&
                tableColumns(field.content || "").length > 0 && (
                  <select
                    key={`sum:${field._id}`}
                    className={`${style.item} ${style.sub}`}
                    value=""
                    aria-label={t("output.sumOf", { label: field.label })}
                    onChange={(event) => placeKey(event.target.value)}
                  >
                    <option value="">{t("output.addSum")}</option>
                    {tableColumns(field.content || "").flatMap((column) =>
                      (korean
                        ? (["sum", "won"] as const)
                        : (["sum"] as const)
                      ).map((kind) => {
                        const mark = { kind, fieldId: field._id, column };
                        return (
                          <option key={markKey(mark)} value={markKey(mark)}>
                            {labelOfMark(mark)}
                          </option>
                        );
                      }),
                    )}
                  </select>
                ),
            ]
          ),
        )}
      <h4>{t("output.automatic")}</h4>
      {AUTO_KINDS.map((kind) => item({ kind }))}
    </div>
  );

  return (
    <div>
      <div className={`${style.bar} ${style.stickyBar}`}>
        <OutputViewSwitch value={view} onChange={setView} writing />
        <span className={style.push} />
        <Button type="ghost" onClick={make}>
          {t("output.make")}
        </Button>
        <Button type="ghost" onClick={remove}>
          {t("output.remove")}
        </Button>
      </div>
      {view === "document" ? (
        <div className={style.desk}>
          <ActivityOutputView
            output={value}
            fields={fields}
            {...sampleAnswers(fields)}
          />
        </div>
      ) : (
        <div className={`${style.builder} ${paletteHost ? style.alone : ""}`}>
          <div className={style.canvas}>
            <MarkdownEditor
              key={round}
              value={value.content}
              onChange={(content) => onChange({ content })}
              pageViewDefault
              onImageUpload={onImageUpload}
              extraExtensions={extensions}
            />
          </div>
          {paletteHost ? createPortal(palette, paletteHost) : palette}
        </div>
      )}
    </div>
  );
};

export default OutputEditor;
