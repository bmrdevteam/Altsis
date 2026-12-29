import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { flipImage, parseImageTransform, rotateImage, transformStyles } from "./ieum/imageStyle";
import SiteButton from "./SiteButton";
import { TSiteEngine } from "./siteEngine";
import { TSitePick, TStyles } from "./siteState";
import style from "./sitePage.module.scss";

const WEIGHTS = ["300", "400", "500", "600", "700", "800"];
const FITS = ["fill", "contain", "cover", "none"] as const;
const fitName = (fit: string) => `site.fits.${FITS.find((each) => each === fit) ?? "fill"}` as const;

type TNumberLabel = "width" | "height" | "fontSize" | "padding" | "radius" | "opacity";

type Props = { pick: TSitePick; engine: () => TSiteEngine | null; onClose: () => void };

/** 고른 요소의 크기·여백·모양을 숫자로 고치는 칸. 고치는 대로 문서에 보인다. */
const SiteStylePanel = ({ pick, engine, onClose }: Props) => {
  const { t } = useTranslation("editor");
  const { computed } = pick;
  const image = pick.tag === "img";
  const alt = computed.image?.alt ?? "";
  const [draft, setDraft] = useState(alt);
  useEffect(() => setDraft(alt), [alt, pick.sid]);

  const set = (styles: TStyles) => engine()?.setStyle(styles);
  const number = (label: TNumberLabel, value: string, write: (value: number) => TStyles, limits: { max?: number; step?: number } = {}) => (
    <label>
      <span>{t(`site.${label}`)}</span>
      <input
        type="number"
        min={0}
        max={limits.max ?? 5000}
        step={limits.step}
        value={value}
        onChange={(event) => {
          const next = event.target.valueAsNumber;
          if (Number.isFinite(next) && next >= 0 && next <= (limits.max ?? 5000)) set(write(next));
        }}
      />
    </label>
  );
  const choice = (
    label: "fit" | "weight",
    value: string,
    values: readonly string[],
    write: (value: string) => TStyles,
    name = (each: string) => each,
  ) => (
    <label>
      <span>{t(`site.${label}`)}</span>
      <select value={value} onChange={(event) => set(write(event.target.value))}>
        {(values.includes(value) ? values : [...values, value]).map((each) => (
          <option key={each} value={each}>
            {name(each)}
          </option>
        ))}
      </select>
    </label>
  );
  const turn = parseImageTransform(computed.transform);
  const turns = [
    ["turnLeft", () => rotateImage(turn, -1)],
    ["turnRight", () => rotateImage(turn, 1)],
    ["flipH", () => flipImage(turn, "h")],
    ["flipV", () => flipImage(turn, "v")],
  ] as const;

  return (
    <aside className={style.panel} aria-label={t("site.style")}>
      <header>
        <b>{t("site.style")}</b>
        <SiteButton label={t("site.close")} icon="x" onClick={onClose} />
      </header>
      {image ? (
        <>
          <label>
            <span>{t("site.alt")}</span>
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => draft !== alt && engine()?.setAlt(draft)}
              onKeyDown={(event) => event.key === "Enter" && !event.nativeEvent.isComposing && event.currentTarget.blur()}
            />
          </label>
          {/* 한쪽을 바꾸면 다른 쪽이 비율대로 따라온다 */}
          {number("width", computed.width, (value) => ({ width: `${value}px`, height: "auto" }))}
          {number("height", computed.height, (value) => ({ height: `${value}px`, width: "auto" }))}
          {choice(
            "fit",
            computed.objectFit,
            FITS,
            (value) => ({ "object-fit": value }),
            (each) => t(fitName(each)),
          )}
          <div className={style.turns}>
            {turns.map(([label, next]) => (
              <button key={label} type="button" onClick={() => set(transformStyles(next()))}>
                {t(`site.${label}`)}
              </button>
            ))}
            <button type="button" onClick={() => set({ width: null, height: null, transform: null })}>
              {t("site.original")}
            </button>
          </div>
        </>
      ) : (
        <>
          {number("fontSize", computed.fontSize, (value) => ({ "font-size": `${value}px` }), { max: 500 })}
          {choice("weight", computed.fontWeight, WEIGHTS, (value) => ({ "font-weight": value }))}
          {number("width", computed.width, (value) => ({ width: `${value}px` }))}
          {number("height", computed.height, (value) => ({ height: `${value}px` }))}
          {number("padding", computed.padding, (value) => ({ [pick.tag === "section" ? "padding-block" : "padding"]: `${value}px` }), {
            max: 1000,
          })}
        </>
      )}
      {number("radius", computed.borderRadius, (value) => ({ "border-radius": `${value}px` }), { max: 1000 })}
      {number("opacity", computed.opacity, (value) => ({ opacity: String(value) }), { max: 1, step: 0.05 })}
    </aside>
  );
};

export default SiteStylePanel;
