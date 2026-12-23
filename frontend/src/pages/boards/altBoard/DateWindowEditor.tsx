import { useTranslation } from "react-i18next";

type TWindow = { availableFrom?: string; availableUntil?: string; availableFromDays?: number; availableUntilDays?: number };

/**
 * 날짜 칸의 「선택 가능」 기간(#2669). 시작·끝 시각이 둘 다 있을 때만 제한이 걸리는데(화면 AltFormRenderer·서버 responseAnswers 같은 규칙)
 * 날 수만 채워 보여 줘서 제한이 걸린 줄 알았다. 켜고 끄는 상자를 두고, 켜면 00:00 ~ 23:59로 채운다. 꺼져 있으면 날 수 칸도 막는다.
 */
const DateWindowEditor = ({ validation, onChange, inputClass }: { validation?: TWindow; onChange: (next: TWindow) => void; inputClass: string }) => {
  const { t } = useTranslation("forms");
  const v = validation || {};
  const on = Boolean(v.availableFrom && v.availableUntil);
  const set = (patch: TWindow) => onChange({ ...v, ...patch });
  const small = { fontSize: "11px", color: "var(--text-color-2)" };
  const box = { fontSize: "12px", padding: "3px 6px" };
  const days = (n: number) => (n === 0 ? t("builder.date.sameDay") : n === 1 ? t("builder.date.dayBefore") : t("builder.date.nDaysBefore", { n }));
  return (
    <>
      <div style={{ display: "flex", gap: "4px", alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ fontSize: "12px", color: "var(--text-color-2)", display: "flex", gap: "4px", alignItems: "center" }}>
          <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked ? { availableFrom: "00:00", availableUntil: "23:59" } : { availableFrom: "", availableUntil: "" })} />
          {t("builder.date.selectable")}
        </label>
        <input className={inputClass} type="number" min={0} disabled={!on} style={{ ...box, width: "40px", textAlign: "center" }} value={v.availableFromDays ?? 1} onChange={(e) => set({ availableFromDays: Number(e.target.value) })} />
        <span style={small}>{t("builder.date.daysBefore")}</span>
        <input className={inputClass} type="time" disabled={!on} style={{ ...box, width: "90px" }} value={v.availableFrom ?? ""} onChange={(e) => set({ availableFrom: e.target.value })} />
        <span style={small}>~</span>
        <input className={inputClass} type="number" min={0} disabled={!on} style={{ ...box, width: "40px", textAlign: "center" }} value={v.availableUntilDays ?? 0} onChange={(e) => set({ availableUntilDays: Number(e.target.value) })} />
        <span style={small}>{t("builder.date.daysAfter")}</span>
        <input className={inputClass} type="time" disabled={!on} style={{ ...box, width: "90px" }} value={v.availableUntil ?? ""} onChange={(e) => set({ availableUntil: e.target.value })} />
      </div>
      {on && (
        <div style={{ ...small, fontStyle: "italic" }}>
          {t("builder.date.example", {
            from: days(v.availableFromDays ?? 1),
            fromTime: v.availableFrom,
            until: (v.availableUntilDays ?? 0) === 0 ? t("builder.date.sameDay") : t(v.availableUntilDays === 1 ? "builder.date.nDaysAfterOne" : "builder.date.nDaysAfterMany", { n: v.availableUntilDays }),
            untilTime: v.availableUntil,
          })}
        </div>
      )}
    </>
  );
};

export default DateWindowEditor;
