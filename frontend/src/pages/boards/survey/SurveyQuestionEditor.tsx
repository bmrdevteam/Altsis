import DriveAttach from "components/drive/attach/DriveAttach";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import style from "./survey.module.scss";
import Input from "components/input/Input";
import Select from "components/select/Select";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import {
  TSurveyQuestion,
  TSurveyQuestionType,
  TSurveyOption,
  TSurveyFileInfo,
} from "types/survey";

/** 질문 유형의 순서. 이름은 사전(boards:survey.type)에서 찾는다. */
export const SURVEY_QUESTION_TYPES: TSurveyQuestionType[] = [
  "singleChoice", "multipleChoice", "shortText", "longText", "rating", "linearScale", "dropdown", "date", "fileUpload",
];

type Props = {
  index: number;
  question: TSurveyQuestion;
  onChange: (updated: TSurveyQuestion) => void;
  onRemove: () => void;
  onDuplicate: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  postId?: string;
};

const SurveyQuestionEditor = ({
  index,
  question,
  onChange,
  onRemove,
  onDuplicate,
  onMoveUp,
  onMoveDown,
  postId,
}: Props) => {
  const { t } = useTranslation("boards");
  const { SurveyResponseAPI } = useAPIv2();
  const fileRef = useRef<HTMLInputElement>(null);
  const [showAttachments, setShowAttachments] = useState(
    () => (question.attachments?.length || 0) > 0
  );

  const update = (partial: Partial<TSurveyQuestion>) => {
    onChange({ ...question, ...partial });
  };

  const addOption = () => {
    const newOpt: TSurveyOption = {
      id: crypto.randomUUID(),
      text: t("survey.option", { n: (question.options?.length || 0) + 1 }),
    };
    update({ options: [...(question.options || []), newOpt] });
  };

  const updateOption = (optId: string, text: string) => {
    update({
      options: (question.options || []).map((o) =>
        o.id === optId ? { ...o, text } : o
      ),
    });
  };

  const removeOption = (optId: string) => {
    update({
      options: (question.options || []).filter((o) => o.id !== optId),
    });
  };

  const uploadFile = async (file?: File) => {
    if (!file) return;

    try {
      const formData = new FormData();
      formData.append("file", file);

      const fileInfo = await SurveyResponseAPI.CSurveyFileUpload({
        query: { post: postId || "temp" },
        data: formData,
      });

      update({
        attachments: [...(question.attachments || []), fileInfo],
      });
    } catch (err) {
      ALERT_ERROR(err);
    }

    if (fileRef.current) fileRef.current.value = "";
  };

  const removeAttachment = (key: string) => {
    update({
      attachments: (question.attachments || []).filter((a) => a.key !== key),
    });
  };

  const hasOptions =
    question.type === "singleChoice" ||
    question.type === "multipleChoice" ||
    question.type === "dropdown";

  return (
    <div className={style.questionCard}>
      <div className={style.questionHeader}>
        <span className={style.questionNumber}>Q{index + 1}</span>
        <div className={style.questionTypeSelect}>
          <Select
            options={SURVEY_QUESTION_TYPES.map((value) => ({ text: t(`survey.type.${value}`), value }))}
            defaultSelectedValue={question.type}
            appearence="flat"
            onChange={(value: string) => {
              const newType = value as TSurveyQuestionType;
              const needsOptions =
                newType === "singleChoice" ||
                newType === "multipleChoice" ||
                newType === "dropdown";
              update({
                type: newType,
                options: needsOptions
                  ? question.options?.length
                    ? question.options
                    : [
                        { id: crypto.randomUUID(), text: t("survey.option", { n: 1 }) },
                        { id: crypto.randomUUID(), text: t("survey.option", { n: 2 }) },
                      ]
                  : [],
              });
            }}
          />
        </div>
        <div className={style.questionActions}>
          {onMoveUp && (
            <button
              type="button"
              className={style.moveBtn}
              onClick={onMoveUp}
              title={t("survey.q.up")}
              aria-label={t("survey.q.upAria")}
            >
              ↑
            </button>
          )}
          {onMoveDown && (
            <button
              type="button"
              className={style.moveBtn}
              onClick={onMoveDown}
              title={t("survey.q.down")}
              aria-label={t("survey.q.downAria")}
            >
              ↓
            </button>
          )}
          <button
            type="button"
            className={style.duplicateBtn}
            onClick={onDuplicate}
            title={t("survey.q.duplicate")}
            aria-label={t("survey.q.duplicateAria")}
          >
            ⧉
          </button>
          <button
            type="button"
            className={style.removeBtn}
            onClick={onRemove}
            title={t("survey.q.delete")}
            aria-label={t("survey.q.deleteAria")}
          >
            ×
          </button>
        </div>
      </div>

      <div className={style.questionBody}>
        <Input
          placeholder={t("survey.q.titlePlaceholder")}
          value={question.title}
          onChange={(e: any) => update({ title: e.target.value })}
        />
        <Input
          placeholder={t("survey.q.descPlaceholder")}
          value={question.description || ""}
          onChange={(e: any) => update({ description: e.target.value })}
        />

        {/* 선택지 편집 */}
        {hasOptions && (
          <div>
            {(question.options || []).map((opt) => (
              <div key={opt.id} className={style.optionRow}>
                <div className={style.optionInput}>
                  <Input
                    value={opt.text}
                    onChange={(e: any) => updateOption(opt.id, e.target.value)}
                    placeholder={t("survey.q.optionPlaceholder")}
                  />
                </div>
                <button
                  type="button"
                  className={style.removeBtn}
                  onClick={() => removeOption(opt.id)}
                  aria-label={t("survey.q.removeOptionAria", { text: opt.text })}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              type="button"
              className={style.addOptionBtn}
              onClick={addOption}
            >
              {t("survey.q.addOption")}
            </button>
          </div>
        )}

        {/* 선형 배율 설정 */}
        {question.type === "linearScale" && (
          <div className={style.scaleRow}>
            <div className={style.scaleField}>
              <span>{t("survey.q.min")}</span>
              <input
                type="number"
                value={question.scaleMin ?? 1}
                onChange={(e) => update({ scaleMin: Number(e.target.value) })}
              />
            </div>
            <div className={style.scaleField}>
              <span>{t("survey.q.max")}</span>
              <input
                type="number"
                value={question.scaleMax ?? 5}
                onChange={(e) => update({ scaleMax: Number(e.target.value) })}
              />
            </div>
            <Input
              placeholder={t("survey.q.minLabel")}
              value={question.scaleMinLabel || ""}
              onChange={(e: any) => update({ scaleMinLabel: e.target.value })}
            />
            <Input
              placeholder={t("survey.q.maxLabel")}
              value={question.scaleMaxLabel || ""}
              onChange={(e: any) => update({ scaleMaxLabel: e.target.value })}
            />
          </div>
        )}

        {/* 파일 업로드 설정 */}
        {question.type === "fileUpload" && (
          <div className={style.scaleRow}>
            <div className={style.scaleField}>
              <span>{t("survey.q.maxFiles")}</span>
              <input
                type="number"
                value={question.maxFiles ?? 1}
                min={1}
                max={10}
                onChange={(e) => update({ maxFiles: Number(e.target.value) })}
              />
            </div>
            <div className={style.scaleField}>
              <span>{t("survey.q.maxSize")}</span>
              <input
                type="number"
                value={Math.round((question.maxFileSize ?? 10485760) / 1048576)}
                min={1}
                max={20}
                onChange={(e) =>
                  update({ maxFileSize: Number(e.target.value) * 1048576 })
                }
              />
            </div>
          </div>
        )}

        {/* 질문 첨부파일 (접힌 상태 기본) */}
        {!showAttachments ? (
          <button
            type="button"
            className={style.attachmentToggle}
            onClick={() => setShowAttachments(true)}
          >
            {t("survey.q.attach")}
          </button>
        ) : (
          <div className={style.attachmentArea}>
            {(question.attachments || []).length > 0 && (
              <div className={style.attachmentList}>
                {(question.attachments || []).map((att) => (
                  <div key={att.key} className={style.attachmentItem}>
                    <span>{att.fileName}</span>
                    <button
                      type="button"
                      className={style.removeBtn}
                      onClick={() => removeAttachment(att.key)}
                      aria-label={t("survey.q.removeAttachAria", { name: att.fileName })}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              className={style.fileInput}
              onChange={(e) => uploadFile(e.target.files?.[0])}
            />
            <button
              type="button"
              className={style.addOptionBtn}
              onClick={() => fileRef.current?.click()}
            >
              {t("survey.q.attach")}
            </button>
            <DriveAttach max={1} onFiles={([file]) => uploadFile(file)} />
          </div>
        )}

        {/* 필수 여부 토글 */}
        <label className={style.requiredToggle}>
          <input
            type="checkbox"
            checked={question.isRequired || false}
            onChange={(e) => update({ isRequired: e.target.checked })}
          />
          {t("survey.q.required")}
        </label>
      </div>
    </div>
  );
};

export default SurveyQuestionEditor;
