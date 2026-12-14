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
        console.error("서명·그림 이미지 주소를 받지 못했습니다.", err);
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
          alt={mode === "signature" ? "제출한 서명" : "제출한 그림"}
          loading="lazy"
        />
      ) : (
        <span className={style.answerImagePlaceholder}>
          {failed ? "이미지를 불러오지 못했습니다." : "불러오는 중..."}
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

const FILE_NAME: Record<TSketchPadMode, string> = {
  signature: "서명.png",
  drawing: "그림.png",
};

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
      data.append("file", new File([png], FILE_NAME[mode], { type: "image/png" }));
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
              {isSignature ? "다시 서명" : "다시 그리기"}
            </button>
            <button
              type="button"
              className={style.linkBtn}
              onClick={() => onChange(null)}
            >
              {isSignature ? "서명 지우기" : "그림 지우기"}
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
      {isSignature ? "서명하기" : "그리기"}
    </button>
  );
};
