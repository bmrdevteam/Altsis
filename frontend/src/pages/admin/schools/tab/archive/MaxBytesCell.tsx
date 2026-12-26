import i18n from "i18n";
import { useEffect, useState } from "react";
import style from "./maxBytesCell.module.scss";

/** 글 칸의 최대 바이트. 비었거나 1보다 작으면 막지 않는다(undefined) */
export const toMaxBytes = (value: unknown): number | undefined => {
  const max = Math.floor(Number(value));
  return Number.isFinite(max) && max > 0 ? max : undefined;
};

type Props = { name: string; value?: number; onSave: (value: number | undefined) => void };

/** 양식 설정의 「최대 byte」 칸. 한 글자마다가 아니라 칸을 나올 때(또는 Enter) 저장한다. */
const MaxBytesCell = ({ name, value, onSave }: Props) => {
  const [text, setText] = useState(String(value ?? ""));
  useEffect(() => setText(String(value ?? "")), [value]);

  const commit = () => {
    const next = toMaxBytes(text);
    setText(String(next ?? ""));
    if (next !== value) onSave(next);
  };
  return (
    <input
      inputMode="numeric"
      className={style.input}
      value={text}
      placeholder={i18n.t("admin:schools.archive.noLimit")}
      aria-label={`${name} ${i18n.t("admin:schools.archive.maxBytes")}`}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ""))}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
    />
  );
};

export default MaxBytesCell;
