import i18n from "i18n";
import { useEffect, useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import type { TFormImageAnswer } from "types/altForm";
import SketchPad, { type TSketchPadMode } from "./SketchPad";
import { formatImageAnswer, isFormImageAnswer } from "./formSpecialAnswer";
import style from "./sketchPad.module.scss";

/** 양식 첨부 이미지의 짧은 열람 주소. 키가 바뀌면 새로 받는다. */
const useFormImageViewUrl = (answer: TFormImageAnswer | null) => {
  const { FileAPI } = useAPIv2();
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const key = answer?.key;
  const name = answer?.originalName;

  useEffect(() => {
    setUrl(null);
    setFailed(false);
    if (!key || !name) return;
    let cancelled = false;
    FileAPI.RSignedUrlDocument({ query: { key, fileName: name, view: true } })
      .then(({ preSignedUrl }) => {
        if (!cancelled) setUrl(preSignedUrl);
      })
      .catch((err) => {
        if (cancelled) return;
        setFailed(true);
        console.error(i18n.t("forms:image.urlFailed"), err);
      });
    return () => {
      cancelled = true;
    };
    // FileAPI는 렌더마다 새로 만들어지므로 키로만 다시 부른다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, name]);

  return { url, failed };
};

type ViewProps = {
  mode: TSketchPadMode;
  value: unknown;
};

/** 제출된 서명·그림 보기 (읽기 전용) */
export const FormImageAnswerView = ({ mode, value }: ViewProps) => {
  const answer = isFormImageAnswer(value) ? value : null;
  const { url, failed } = useFormImageViewUrl(answer);
  if (!answer) return <span className={style.answerImagePlaceholder}>-</span>;

  const summary = formatImageAnswer(mode, answer);
  const sizeClass =
    mode === "signature"
      ? style.answerImageSignature
      : style.answerImageDrawing;

  return (
    <div className={style.answerImageWrap}>
      {url ? (
        <img
          className={`${style.answerImage} ${sizeClass}`}
          src={url}
          alt={mode === "signature" ? i18n.t("forms:image.submittedSignature") : i18n.t("forms:image.submittedDrawing")}
          loading="lazy"
        />
      ) : (
        <span className={style.answerImagePlaceholder}>
          {failed ? i18n.t("forms:image.loadFailed") : i18n.t("forms:image.loading")}
        </span>
      )}
      {mode === "signature" && (
        <span className={style.answerMeta}>{summary}</span>
      )}
    </div>
  );
};

type FieldProps = {
  mode: TSketchPadMode;
  value: unknown;
  disabled?: boolean;
  onChange: (next: TFormImageAnswer | null) => void;
};

/** 올리는 파일 이름. 만드는 사람의 화면 언어로 붙는다. */
const fileNameOf = (mode: TSketchPadMode): string =>
  i18n.t(mode === "signature" ? "forms:image.fileSignature" : "forms:image.fileDrawing");

/** 응답 화면의 서명·손그림 항목: 패드로 그려 양식 첨부로 올린다 */
export const FormImageAnswerField = ({
  mode,
  value,
  disabled,
  onChange,
}: FieldProps) => {
  const { FileAPI } = useAPIv2();
  const answer = isFormImageAnswer(value) ? value : null;
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const isSignature = mode === "signature";

  const upload = async (png: Blob) => {
    setUploading(true);
    try {
      const data = new FormData();
      data.append("file", new File([png], fileNameOf(mode), { type: "image/png" }));
      const result = await FileAPI.CUploadFileForm({ data });
      onChange({
        originalName: result.originalName,
        key: result.key,
        mimeType: result.mimeType || "image/png",
        size: result.size,
        ...(isSignature ? { signedAt: new Date().toISOString() } : {}),
      });
      setEditing(false);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setUploading(false);
    }
  };

  if (editing && !disabled) {
    return (
      <SketchPad
        mode={mode}
        busy={uploading}
        onSubmit={upload}
        onCancel={() => setEditing(false)}
      />
    );
  }

  if (answer) {
    return (
      <div className={style.answerImageWrap}>
        <FormImageAnswerView mode={mode} value={answer} />
        {!disabled && (
          <div className={style.answerActions}>
            <button
              type="button"
              className={style.linkBtn}
              onClick={() => setEditing(true)}
            >
              {isSignature ? i18n.t("forms:image.resign") : i18n.t("forms:image.redraw")}
            </button>
            <button
              type="button"
              className={style.linkBtn}
              onClick={() => onChange(null)}
            >
              {isSignature ? i18n.t("forms:image.clearSignature") : i18n.t("forms:image.clearDrawing")}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (disabled) {
    return <span className={style.answerImagePlaceholder}>-</span>;
  }

  return (
    <button
      type="button"
      className={style.startBtn}
      onClick={() => setEditing(true)}
    >
      <span className="material-symbols-outlined" aria-hidden>
        {isSignature ? "signature" : "draw"}
      </span>
      {isSignature ? i18n.t("forms:image.sign") : i18n.t("forms:image.draw")}
    </button>
  );
};
