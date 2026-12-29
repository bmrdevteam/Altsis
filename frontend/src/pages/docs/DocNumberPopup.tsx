/** 「번호와 서명」 창: 학교의 문서번호 규칙과 서명 그림. 규칙은 「저장」, 서명은 바로 저장된다. */
import i18n from "i18n";
import { useEffect, useMemo, useState } from "react";
import Loading from "components/loading/Loading";
import Popup from "components/popup/Popup";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDocSettingAPI from "hooks/useDocSettingAPI";
import { TDocNoDigits, TDocNoRule, TDocNoStart, TDocSetting } from "types/docSettings";
import { DOC_NO_TOKENS, joinFormat, previewDocNo, splitFormat, TDocNoParts, TDocNoToken } from "utils/docNumber";
import DocSigns from "./DocSigns";
import { Seg } from "./docUi";
import docStyle from "./docIssue.module.scss";
import style from "./docNumber.module.scss";

type Props = {
  school: string;
  setState: (open: boolean) => void;
  onChange?: (setting: TDocSetting) => void;
};

const TOKEN_NAME: Record<TDocNoToken, "pages:docNo.year" | "pages:docNo.seq" | "pages:docNo.form"> = {
  year: "pages:docNo.year",
  no: "pages:docNo.seq",
  form: "pages:docNo.form",
};

type TextProps = { value: string; label: string; onChange: (value: string) => void };
/** 자리 앞뒤의 글자. 비어 있어도 눌러 쓸 수 있게 조금 자리를 둔다. */
const FormatText = ({ value, label, onChange }: TextProps) => (
  <input
    className={style.text}
    aria-label={label}
    value={value}
    maxLength={20}
    style={{ width: `${Math.max(1.2, value.length * 1.05 + 0.6)}em` }}
    onChange={(e) => onChange(e.target.value.replace(/[{}]/g, ""))}
  />
);

const DocNumberPopup = ({ school, setState, onChange }: Props) => {
  const api = useDocSettingAPI();
  const [setting, setSetting] = useState<TDocSetting | null>(null);
  const [rule, setRule] = useState<TDocNoRule | null>(null);
  // 다음 번호는 고쳤을 때만 보낸다. 열어 둔 사이 발급된 번호를 되돌리지 않게.
  const [next, setNext] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const take = (saved: TDocSetting) => {
    setSetting(saved);
    onChange?.(saved);
  };

  useEffect(() => {
    let cancelled = false;
    api
      .RDocSetting(school)
      .then((saved) => {
        if (cancelled) return;
        setSetting(saved);
        setRule(saved.rule);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        if (!cancelled) setState(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school]);

  const parts = useMemo(() => splitFormat(rule?.format || ""), [rule?.format]);
  const setParts = (value: TDocNoParts) => setRule((r) => r && { ...r, format: joinFormat(value) });
  const used = new Set(parts.items.map((item) => item.token));
  const upcoming = setting && rule ? setting.next[rule.startMonth] : null;
  const nextText = next ?? String(upcoming?.seq ?? "");

  const save = async () => {
    if (!rule || busy) return;
    setBusy(true);
    try {
      take(await api.UDocNumber(school, rule, next === null ? undefined : Number(next)));
      setState(false);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popup
      setState={setState}
      closeBtn
      contentScroll
      style={{ maxWidth: "640px", width: "100%" }}
      title={
        <span className={style.head}>
          {i18n.t("pages:docNo.title")}
          <button type="button" className={`${docStyle.btn} ${docStyle.primary}`} disabled={busy || !rule || !used.has("no")} onClick={save}>
            {i18n.t("pages:docNo.save")}
          </button>
        </span>
      }
    >
      {!setting || !rule || !upcoming ? (
        <Loading height="200px" />
      ) : (
        <div className={style.body}>
          <h3>{i18n.t("pages:docNo.number")}</h3>
          <div className={style.format} role="group" aria-label={i18n.t("pages:docNo.number")}>
            <FormatText value={parts.lead} label={i18n.t("pages:docNo.lead")} onChange={(lead) => setParts({ ...parts, lead })} />
            {parts.items.map((item, i) => (
              <span className={style.item} key={item.token}>
                <button
                  type="button"
                  className={style.token}
                  aria-label={i18n.t("pages:docNo.remove", { name: i18n.t(TOKEN_NAME[item.token]) })}
                  onClick={() => {
                    const before = parts.items[i - 1];
                    const items = parts.items.filter((_, j) => j !== i);
                    if (before) items[i - 1] = { ...before, after: before.after + item.after };
                    setParts({ lead: before ? parts.lead : parts.lead + item.after, items });
                  }}
                >
                  {i18n.t(TOKEN_NAME[item.token])} <em aria-hidden="true">×</em>
                </button>
                <FormatText
                  value={item.after}
                  label={i18n.t("pages:docNo.after", { name: i18n.t(TOKEN_NAME[item.token]) })}
                  onChange={(after) => setParts({ ...parts, items: parts.items.map((one, j) => (j === i ? { ...one, after } : one)) })}
                />
              </span>
            ))}
          </div>
          {used.size < DOC_NO_TOKENS.length && (
            <div className={style.adds}>
              {DOC_NO_TOKENS.filter((token) => !used.has(token)).map((token) => (
                <button type="button" className={docStyle.btn} key={token} onClick={() => setParts({ ...parts, items: [...parts.items, { token, after: "" }] })}>
                  + {i18n.t(TOKEN_NAME[token])}
                </button>
              ))}
            </div>
          )}
          <div className={style.preview}>
            <span>{i18n.t("pages:docNo.nextDoc")}</span>
            <b>{previewDocNo(rule, { year: upcoming.year, seq: Number(nextText) || 0, form: i18n.t("pages:docNo.form") })}</b>
          </div>

          <div className={style.row}>
            <span>{i18n.t("pages:docNo.pad")}</span>
            <Seg<string>
              label={i18n.t("pages:docNo.pad")}
              value={String(rule.digits)}
              options={[
                ["0", "7"],
                ["3", "007"],
                ["4", "0007"],
              ]}
              onChange={(digits) => setRule({ ...rule, digits: Number(digits) as TDocNoDigits })}
            />
          </div>
          <div className={style.row}>
            <span>{i18n.t("pages:docNo.restart")}</span>
            <Seg<string>
              label={i18n.t("pages:docNo.restart")}
              value={String(rule.startMonth)}
              options={[
                ["1", i18n.t("pages:docNo.january")],
                ["3", i18n.t("pages:docNo.march")],
                ["0", i18n.t("pages:docNo.never")],
              ]}
              onChange={(startMonth) => setRule({ ...rule, startMonth: Number(startMonth) as TDocNoStart })}
            />
          </div>
          <div className={style.row}>
            <label htmlFor="doc-no-next">{i18n.t("pages:docNo.next")}</label>
            <input
              id="doc-no-next"
              className={style.next}
              inputMode="numeric"
              value={nextText}
              maxLength={7}
              onChange={(e) => setNext(e.target.value.replace(/\D/g, ""))}
            />
          </div>

          <DocSigns school={school} signs={setting.signs} onChange={take} />
        </div>
      )}
    </Popup>
  );
};

export default DocNumberPopup;
