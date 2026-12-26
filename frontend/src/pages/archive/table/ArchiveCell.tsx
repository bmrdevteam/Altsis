import i18n from "i18n";
import { byteLength } from "utils/byteLength";
import { TSchoolFormArchiveField } from "types/schools";
import { maxBytesOf } from "../archiveLimits";
import { TArchiveFile } from "../useArchiveUpload";
import ArchiveFileCell from "./ArchiveFileCell";
import style from "./archiveTable.module.scss";

type Props = {
  field: TSchoolFormArchiveField;
  value: any;
  /** 화면 읽기 프로그램이 읽는 칸 이름(학생 이름과 항목) */
  name: string;
  editable: boolean;
  onChange: (value: any) => void;
  onOpenFile: (file: TArchiveFile) => void;
  /** 파일을 올리는 동안 true */
  onBusy?: (busy: boolean) => void;
};

/** 최대의 이만큼을 넘으면 고르지 않은 칸에도 바이트 수를 보인다. */
const NEAR = 0.8;

/** 글 칸: 바이트 수가 칸 안에 있고, 넘치면 칸이 붉어진다. 높이는 글에 맞춰 늘어난다(같은 글을 뒤에 깔아 잰다). */
export const TextCell = (props: { value: any; max: number | null; name: string; onChange: (value: string) => void }) => {
  const { max } = props;
  const text = String(props.value ?? "");
  const bytes = byteLength(text);
  const over = !!max && bytes > max;
  const tone = over ? style.over : max && bytes > max * NEAR ? style.near : "";
  return (
    <div className={`${style.cell} ${tone}`}>
      <div className={style.grow} data-text={text}>
        <textarea
          rows={1}
          value={text}
          aria-label={props.name}
          aria-invalid={over}
          onChange={(e) => props.onChange(e.target.value)}
        />
      </div>
      <span className={style.bytes}>{max ? `${bytes} / ${max}` : `${bytes} byte`}</span>
    </div>
  );
};

/** 표의 칸 하나. 고칠 수 없으면 글로만 보인다. */
const ArchiveCell = ({ field, value, name, editable, onChange, onOpenFile, onBusy }: Props) => {
  if (field.type === "file" || field.type === "file-image") {
    return (
      <ArchiveFileCell
        file={value?.key ? value : undefined}
        image={field.type === "file-image"}
        name={name}
        editable={editable}
        onChange={onChange}
        onOpen={onOpenFile}
        onBusy={onBusy}
      />
    );
  }
  if (!editable) return <div className={style.plain}>{String(value ?? "")}</div>;
  if (field.type === "select") {
    const text = String(value ?? "");
    const options = field.options ?? [];
    return (
      <div className={style.cell}>
        <select value={text} aria-label={name} onChange={(e) => onChange(e.target.value)}>
          <option value="" aria-label={i18n.t("pages:archive.conflict.blank")} />
          {(options.includes(text) || !text ? options : [text, ...options]).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (field.type === "input-number") {
    return (
      <div className={style.cell}>
        <input
          className={style.number}
          inputMode="decimal"
          value={String(value ?? "")}
          aria-label={name}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.-]/g, ""))}
        />
      </div>
    );
  }
  return <TextCell value={value} max={maxBytesOf(field)} name={name} onChange={onChange} />;
};

export default ArchiveCell;
