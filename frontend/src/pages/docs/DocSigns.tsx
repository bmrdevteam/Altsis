/** 학교 서명 목록: 그림을 올리고, 크기를 고르고, 바꾸고, 지운다. */
import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDocSettingAPI from "hooks/useDocSettingAPI";
import { TDocSetting, TDocSign } from "types/docSettings";
import { Seg } from "./docUi";
import docStyle from "./docIssue.module.scss";
import style from "./docNumber.module.scss";

type Props = { school: string; signs: TDocSign[]; onChange: (setting: TDocSetting) => void };

const ACCEPT = "image/png,image/jpeg,image/webp";

const DocSigns = ({ school, signs, onChange }: Props) => {
  const api = useDocSettingAPI();
  const fileRef = useRef<HTMLInputElement>(null);
  /** 파일을 고르면 할 일: 이름이 있으면 그 서명의 그림을 바꾸고, 없으면 새 서명 */
  const target = useRef<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ file: File; url: string } | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => () => { if (adding) URL.revokeObjectURL(adding.url); }, [adding]);

  const run = async (work: () => Promise<TDocSetting>) => {
    if (busy) return false;
    setBusy(true);
    try {
      onChange(await work());
      return true;
    } catch (err) {
      ALERT_ERROR(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const pickFile = (label: string | null) => {
    target.current = label;
    fileRef.current?.click();
  };
  const onFile = (file?: File) => {
    if (!file) return;
    const label = target.current;
    if (label) {
      run(() => api.CDocSign(school, label, file, true));
      return;
    }
    setPicked(null);
    setName("");
    setAdding({ file, url: URL.createObjectURL(file) });
  };
  const add = async () => {
    if (adding && name.trim() && (await run(() => api.CDocSign(school, name.trim(), adding.file)))) setAdding(null);
  };
  const remove = async (label: string) => {
    if (window.confirm(i18n.t("pages:docNo.deleteConfirm", { name: label })) && (await run(() => api.DDocSign(school, label)))) setPicked(null);
  };
  const open = signs.find((sign) => sign.label === picked);

  return (
    <section>
      <div className={style.signHead}>
        <h3>{i18n.t("pages:docNo.signs")}</h3>
        <button type="button" className={docStyle.btn} disabled={busy} onClick={() => pickFile(null)}>
          {i18n.t("pages:docNo.add")}
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        hidden
        aria-label={i18n.t("pages:docNo.file")}
        onChange={(e) => {
          onFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {adding && (
        <div className={style.edit}>
          <img src={adding.url} alt="" />
          <input
            type="text"
            className={style.name}
            autoFocus
            maxLength={30}
            value={name}
            aria-label={i18n.t("pages:docNo.name")}
            placeholder={i18n.t("pages:docNo.name")}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && add()}
          />
          <button type="button" className={docStyle.btn} onClick={() => setAdding(null)}>
            {i18n.t("pages:docs.cancel")}
          </button>
          <button type="button" className={`${docStyle.btn} ${docStyle.primary}`} disabled={busy || !name.trim()} onClick={add}>
            {i18n.t("pages:docNo.add")}
          </button>
        </div>
      )}

      {open && (
        <div className={style.edit}>
          <Seg<string>
            label={i18n.t("pages:docNo.size")}
            value={String(open.height)}
            options={[
              ["12", i18n.t("pages:docNo.small")],
              ["18", i18n.t("pages:docNo.medium")],
              ["27", i18n.t("pages:docNo.large")],
            ]}
            onChange={(height) => run(() => api.UDocSign(school, open.label, Number(height)))}
          />
          <button type="button" className={docStyle.btn} disabled={busy} onClick={() => pickFile(open.label)}>
            {i18n.t("pages:docNo.replace")}
          </button>
          <button type="button" className={`${docStyle.btn} ${docStyle.danger}`} disabled={busy} onClick={() => remove(open.label)}>
            {i18n.t("pages:docNo.delete")}
          </button>
        </div>
      )}

      {signs.length > 0 && (
        <div className={style.signs}>
          {signs.map((sign) => (
            <button
              type="button"
              className={style.sign}
              key={sign.label}
              aria-pressed={sign.label === picked}
              onClick={() => setPicked((now) => (now === sign.label ? null : sign.label))}
            >
              <span className={style.signImage}>
                <img src={sign.url} alt="" />
              </span>
              <span className={style.signName}>{sign.label}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
};

export default DocSigns;
