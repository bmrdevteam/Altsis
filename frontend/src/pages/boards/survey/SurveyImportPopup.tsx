import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SURVEY_QUESTION_TYPES } from "./SurveyQuestionEditor";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import style from "./survey.module.scss";
import { TSurvey, TSurveyExportData } from "types/survey";

type Props = {
  setState: (state: boolean) => void;
  onImport: (survey: TSurvey) => void;
};

const SurveyImportPopup = ({ setState, onImport }: Props) => {
  const { t } = useTranslation("boards");
  const [parsed, setParsed] = useState<TSurveyExportData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileSelect = (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const file = files[0];
    if (!file.name.endsWith(".json")) {
      setError(t("survey.import.jsonOnly"));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target?.result as string);
        if (!data.version || !data.survey || !data.survey.questions) {
          setError(t("survey.import.invalid"));
          return;
        }
        setParsed(data);
        setError(null);
      } catch {
        setError(t("survey.import.parseFailed"));
      }
    };
    reader.readAsText(file);
  };

  const handleImport = () => {
    if (!parsed) return;

    const survey: TSurvey = {
      title: parsed.survey.title || "",
      description: parsed.survey.description || "",
      questions: parsed.survey.questions.map((q) => ({
        id: crypto.randomUUID(),
        type: q.type,
        title: q.title,
        description: q.description,
        isRequired: q.isRequired,
        ...(q.options && {
          options: q.options.map((opt) => ({
            id: crypto.randomUUID(),
            text: opt.text,
          })),
        }),
        ...(q.scaleMin !== undefined && { scaleMin: q.scaleMin }),
        ...(q.scaleMax !== undefined && { scaleMax: q.scaleMax }),
        ...(q.scaleMinLabel && { scaleMinLabel: q.scaleMinLabel }),
        ...(q.scaleMaxLabel && { scaleMaxLabel: q.scaleMaxLabel }),
        ...(q.maxFiles !== undefined && { maxFiles: q.maxFiles }),
        ...(q.maxFileSize !== undefined && { maxFileSize: q.maxFileSize }),
      })),
      settings: {
        isAnonymous: parsed.survey.settings.isAnonymous ?? false,
        showResults: parsed.survey.settings.showResults ?? "afterResponse",
        deadline: null,
        allowModify: parsed.survey.settings.allowModify ?? false,
      },
      responseCount: 0,
    };

    onImport(survey);
    setState(false);
  };

  return (
    <Popup
      setState={setState}
      title={t("survey.import.title")}
      closeBtn
      style={{ maxWidth: "520px", width: "100%" }}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
          <Button type="ghost" onClick={() => setState(false)}>
            {t("survey.import.cancel")}
          </Button>
          <Button type="ghost" onClick={handleImport} disabled={!parsed}>
            {t("survey.import.button")}
          </Button>
        </div>
      }
    >
      <div className={style.importContent}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json"
          style={{ display: "none" }}
          onChange={(e) => handleFileSelect(e.target.files)}
        />

        {!parsed ? (
          <div
            className={style.importDropzone}
            onClick={() => fileInputRef.current?.click()}
          >
            <span className={style.importDropzoneText}>
              {t("survey.import.pick")}
            </span>
            <span className={style.importDropzoneHint}>
              {t("survey.import.pickHint")}
            </span>
          </div>
        ) : (
          <div className={style.importPreview}>
            <div className={style.importPreviewHeader}>
              <span className={style.importPreviewTitle}>
                {parsed.survey.title || t("survey.import.untitled")}
              </span>
              <button
                type="button"
                className={style.importChangeBtn}
                onClick={() => {
                  setParsed(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                {t("survey.import.other")}
              </button>
            </div>
            {parsed.survey.description && (
              <p className={style.importPreviewDesc}>
                {parsed.survey.description}
              </p>
            )}
            <div className={style.importPreviewMeta}>
              <span>{t(parsed.survey.questions.length === 1 ? "survey.import.countOne" : "survey.import.countMany", { n: parsed.survey.questions.length })}</span>
              {parsed.survey.settings.isAnonymous && <span>{t("survey.anonymous")}</span>}
            </div>
            <div className={style.importQuestionList}>
              {parsed.survey.questions.map((q, i) => (
                <div key={i} className={style.importQuestionItem}>
                  <span className={style.importQuestionNum}>{i + 1}</span>
                  <span className={style.importQuestionTitle}>
                    {q.title || t("survey.import.untitledQuestion")}
                  </span>
                  <span className={style.importQuestionType}>
                    {q.type === "multipleChoice"
                      ? t("survey.import.multipleChoice")
                      : SURVEY_QUESTION_TYPES.includes(q.type)
                      ? t(`survey.type.${q.type}`)
                      : q.type}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {error && <p className={style.importError}>{error}</p>}
      </div>
    </Popup>
  );
};

export default SurveyImportPopup;
