/** 여기서 바꾸는 키 한 줄. 누르면 새 키를 넣는 칸이 펴진다. */
import { FormEvent, ReactNode, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { PanelButton, PanelIcon, PanelRow, Tone, panelStyle } from "components/panel/Panel";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { formatDayWith } from "i18n/format";
import { TKeyBadge, TONES } from "./keyModel";
import style from "./keys.module.scss";

export const Badge = ({ badge }: { badge: TKeyBadge }) => {
  const { t } = useTranslation("owner");
  return <span className={`${style.badge} ${style[TONES[badge]]}`}>{t(`keys.badge.${badge}` as const)}</span>;
};

export type TKeyInput = { name: string; label: string; secret: boolean; saved: boolean; value?: string };

type Props = {
  icon: string;
  tone: Tone;
  name: string;
  badge: TKeyBadge;
  changeOn: string | null;
  /** 새 키를 만드는 화면 */
  site: { name: string; url: string };
  inputs: TKeyInput[];
  open: boolean;
  onOpen: () => void;
  /** 바뀐 칸만 받는다 */
  onSave: (values: Record<string, string>) => Promise<void>;
  onChangeDay: (changeOn: string | null) => Promise<void>;
  children?: ReactNode;
};

const shortDay = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return formatDayWith({ year, month, day }, { year: "numeric", month: "numeric", day: "numeric" });
};

const KeyRow = ({ icon, tone, name, badge, changeOn, site, inputs, open, onOpen, onSave, onChangeDay, children }: Props) => {
  const { t } = useTranslation("owner");
  const id = useId();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const values = Object.fromEntries(
    inputs.flatMap((input) => {
      const next = (typed[input.name] ?? "").trim();
      return next && next !== input.value ? [[input.name, next]] : [];
    }),
  );

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };
  const save = (event: FormEvent) => {
    event.preventDefault();
    run(async () => {
      await onSave(values);
      setTyped({});
    });
  };

  return (
    <div className={style.item}>
      <button type="button" className={style.head} aria-expanded={open} onClick={onOpen}>
        <PanelIcon type={icon} tone={tone} />
        <span className={style.name}>{name}</span>
        {changeOn && <span className={style.day}>{shortDay(changeOn)}</span>}
        <Badge badge={badge} />
      </button>
      {open && (
        <form className={style.body} onSubmit={save}>
          <div className={style.actions}>
            <a className={panelStyle.button} href={site.url} target="_blank" rel="noreferrer">
              {t("keys.openSite", { name: site.name })}
            </a>
            <PanelButton type="submit" kind="primary" disabled={busy || !Object.keys(values).length}>
              {busy ? t("platform.saving") : t("action.save")}
            </PanelButton>
          </div>
          {inputs.map((input) => (
            <PanelRow key={input.name} label={input.label} htmlFor={`${id}-${input.name}`} wide>
              <input
                id={`${id}-${input.name}`}
                className={panelStyle.input}
                type={input.secret ? "password" : "text"}
                autoComplete="off"
                placeholder={input.secret && input.saved ? t("keys.saved") : ""}
                value={typed[input.name] ?? input.value ?? ""}
                onChange={(event) => setTyped({ ...typed, [input.name]: event.target.value })}
              />
            </PanelRow>
          ))}
          {children}
          <PanelRow label={t("keys.changeOn")} htmlFor={`${id}-day`} wide>
            <input
              id={`${id}-day`}
              className={panelStyle.input}
              type="date"
              disabled={busy}
              value={changeOn ?? ""}
              onChange={(event) => run(() => onChangeDay(event.target.value || null))}
            />
          </PanelRow>
        </form>
      )}
    </div>
  );
};

export default KeyRow;
