/** 활동 만들기의 「출력」 탭: 문서를 쓰고, 문항·결재란·학교 이름을 자리로 꽂는다. */
import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import i18next from "i18n";
import type { Editor } from "@tiptap/react";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import { MarkdownEditor } from "components/markdown";
import { printArea } from "utils/printArea";
import {
  OutputApproval,
  OutputField,
} from "components/markdown/extensions/outputNodes";
import type { TActivityOutput, TAltFormField } from "types/altForm";
import { autoOutput } from "utils/activityOutput/autoOutput";
import { approvalMarks } from "utils/activityOutput/fill";
import {
  AUTO_KINDS,
  approvalHtml,
  isAnswerSheet,
  markKey,
  readMark,
  TAutoKind,
  TOutputMark,
} from "utils/activityOutput/marks";
import { getApprovalLineSteps } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import { isDatePart } from "utils/mergeValue";
import {
  approvalPartsOf,
  isStudentField,
  markOfMerge,
} from "utils/activityOutput/merge";
import { outputLocale } from "utils/activityOutput/locale";
import { paperTone } from "utils/activityOutput/tone";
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

const NOT_PLACED = ["aiChat"];
const WITH_BOXES = ["radio", "select", "checkbox", "multiSelect"];

/** 「결재.교장」 자리에는 「교장」이라고 적는다 */
const mergeLabel = (field: TAltFormField, column: string): string | null => {
  const [part] = column.split("|");
  if (field.type !== "approval")
    return [field.label, part].filter(Boolean).join(" ");
  if (isDatePart(part) && !part.includes(".")) {
    return i18next.t("forms:output.approvedAt");
  }
  // 결재선에서 뺀 단계는 「없어진 문항」으로 보인다
  const step = [...getApprovalLineSteps(field)]
    .sort((a, b) => b.label.length - a.label.length)
    .find(({ label }) => part === label || part.startsWith(`${label}.`));
  if (!step) return null;
  const rest = part.slice(step.label.length + 1);
  return [shownStepLabel(step.label), rest].filter(Boolean).join(" ");
};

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
  const paperRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;

  const labelOfMark = (mark: TOutputMark): string | null => {
    if (!("fieldId" in mark)) return t(`output.${mark.kind}`);
    if (mark.fieldId.startsWith("@")) {
      return t(`output.${mark.fieldId.slice(1) as TAutoKind}`);
    }
    const field = fieldsRef.current.find((one) => one._id === mark.fieldId);
    if (!field) return null;
    const { label } = field;
    if (mark.kind === "merge") return mergeLabel(field, mark.column || "");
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
        keyOf: (text) => {
          const mark = markOfMerge(text, fieldsRef.current);
          return mark && markKey(mark);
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

  const tone = useMemo(() => paperTone(value?.content ?? ""), [value?.content]);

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

  const hasApproval = (fieldId: string) =>
    value.content.includes(approvalHtml(fieldId));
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
          field.type === "approval"
            ? [
                <button
                  key={field._id}
                  type="button"
                  className={style.item}
                  data-placed={hasApproval(field._id) ? "" : undefined}
                  disabled={hasApproval(field._id)}
                  onClick={() => placeApproval(field._id)}
                >
                  {field.label}
                  <Svg type="list_check" width="16px" height="16px" />
                </button>,
                ...approvalPartsOf(field, korean ? "ko" : "en").map((column) =>
                  item(
                    { kind: "merge", fieldId: field._id, column },
                    style.sub,
                  ),
                ),
              ]
            : [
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
              ],
        )}
      <h4>{t("output.automatic")}</h4>
      {AUTO_KINDS.map((kind) => item({ kind }))}
    </div>
  );

  return (
    <div>
      <div className={`${style.bar} ${style.stickyBar}`}>
        <OutputViewSwitch value={view} onChange={setView} writing />
        {view === "document" && isAnswerSheet(value.content, fields) && (
          <Button
            type="ghost"
            ariaLabel={t("output.print")}
            onClick={() =>
              printArea(paperRef.current?.querySelector<HTMLElement>("[data-output-paper]"), { title })
            }
          >
            <Svg type="print" width="18px" height="18px" />
          </Button>
        )}
        <span className={style.push} />
        <Button type="ghost" onClick={make}>
          {t("output.make")}
        </Button>
        <Button type="ghost" onClick={remove}>
          {t("output.remove")}
        </Button>
      </div>
      {view === "document" ? (
        <div className={style.desk} ref={paperRef}>
          <ActivityOutputView
            output={value}
            fields={fields}
            {...sampleAnswers(fields, outputLocale(value.content))}
          />
        </div>
      ) : (
        <div className={`${style.builder} ${paletteHost ? style.alone : ""}`}>
          <div className={style.canvas} style={tone ?? undefined} data-toned={tone ? "" : undefined}>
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
