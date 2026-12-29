import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { storageCategoryLabel } from "utils/storageCategoryLabel";
import { useEffect, useRef, useState } from "react";
import Svg from "assets/svg/Svg";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { PageActions } from "components/sideMenu/PageHead";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { formatBytes } from "pages/admin/schools/tab/dashboardFormat";
import {
  TAcademy,
  TAcademyPlanPrice,
  TAcademyPlanUsage,
  TAcademyPlans,
} from "types/academies";
import {
  SEAT_UNIT,
  SEAT_UNIT_PRICE,
  STORAGE_UNIT_BYTES,
  STORAGE_UNIT_PRICE,
  TOKEN_UNIT,
  TOKEN_UNIT_ALTS,
  TOKEN_UNIT_PRICE,
  altsToTokens,
  bytesToGiB,
  clampUnitPrice,
  formatAltCount,
  formatKrw,
  giBToBytes,
  priceForLimit,
  tokensToAltLimit,
  tokensToAlts,
  usageBarTone,
} from "./planPricing";
import AiCostReport from "./AiCostReport";
import AiModelUsage from "./AiModelUsage";
import CtrlNote from "./CtrlNote";
import style from "./Index.module.scss";

type Props = {
  academyData: TAcademy;
  setAcademyData?: React.Dispatch<any>;
  readOnly?: boolean;
};

export const PlanHint = ({
  text,
  label,
  align = "right",
}: {
  text: string;
  label: string;
  align?: "left" | "right";
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <span className={style.hintWrap} ref={rootRef}>
      <button
        type="button"
        className={style.hintBtn}
        aria-label={label}
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
      >
        <Svg type="info-circle" width="14px" height="14px" />
      </button>
      {open && (
        <span
          className={`${style.hintPopover} ${
            align === "left" ? style.hintPopoverLeft : ""
          }`}
          role="tooltip"
        >
          {text}
        </span>
      )}
    </span>
  );
};

const usageRatio = (used: number, limit: number | null) => {
  if (limit == null || limit <= 0) return 0;
  return Math.min(1, used / limit);
};

const nudgeLimit = (current: number | null, delta: number) => {
  const next = Math.max(0, (current || 0) + delta);
  return next === 0 ? null : next;
};

type LimitStepperProps = {
  label: string;
  value: number | null;
  suffix: string;
  fineStep: number;
  coarseStep: number;
  coarseDownLabel: string;
  coarseUpLabel: string;
  onChange: (next: number | null) => void;
};

const LimitStepper = ({
  label,
  value,
  suffix,
  fineStep,
  coarseStep,
  coarseDownLabel,
  coarseUpLabel,
  onChange,
}: LimitStepperProps) => {
  const [draft, setDraft] = useState(value == null ? "" : String(value));

  useEffect(() => {
    setDraft(value == null ? "" : String(value));
  }, [value]);

  const commitDraft = () => {
    const trimmed = draft.trim();
    if (trimmed === "") {
      if (value != null) onChange(null);
      return;
    }
    const parsed = Number(trimmed.replace(/,/g, ""));
    if (!Number.isFinite(parsed)) {
      setDraft(value == null ? "" : String(value));
      return;
    }
    const next = parsed <= 0 ? null : Math.floor(parsed);
    if (next !== value) onChange(next);
  };

  return (
    <div className={style.limitRow}>
      <span className={style.limitLabel}>{label}</span>
      <div className={style.stepper} role="group" aria-label={label}>
        <button
          type="button"
          className={`${style.stepBtn} ${style.stepBtnCoarse}`}
          onClick={() => onChange(nudgeLimit(value, -coarseStep))}
          aria-label={i18n.t("owner:plans.decrease", { what: coarseDownLabel })}
        >
          −{coarseDownLabel}
        </button>
        <button
          type="button"
          className={style.stepBtn}
          onClick={() => onChange(nudgeLimit(value, -fineStep))}
          aria-label={i18n.t("owner:plans.decrease", { what: `${fineStep}${suffix}` })}
        >
          −
        </button>
        <div className={style.stepValue}>
          <input
            className={style.stepInput}
            type="number"
            min={0}
            step={1}
            inputMode="numeric"
            placeholder={i18n.t("owner:none")}
            aria-label={label}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.currentTarget.blur();
              }
            }}
          />
          <span className={style.stepSuffix}>{suffix}</span>
        </div>
        <button
          type="button"
          className={style.stepBtn}
          onClick={() => onChange(nudgeLimit(value, fineStep))}
          aria-label={i18n.t("owner:plans.increase", { what: `${fineStep}${suffix}` })}
        >
          +
        </button>
        <button
          type="button"
          className={`${style.stepBtn} ${style.stepBtnCoarse}`}
          onClick={() => onChange(nudgeLimit(value, coarseStep))}
          aria-label={i18n.t("owner:plans.increase", { what: coarseUpLabel })}
        >
          +{coarseUpLabel}
        </button>
      </div>
    </div>
  );
};

type UnitPriceFieldProps = {
  caption: string;
  value: number;
  fallback: number;
  onChange: (next: number) => void;
};

const UnitPriceField = ({
  caption,
  value,
  fallback,
  onChange,
}: UnitPriceFieldProps) => {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commitDraft = () => {
    const parsed = Number(draft.replace(/,/g, ""));
    const next = clampUnitPrice(parsed, fallback);
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <label className={style.unitPriceLabel}>
      {caption}
      <input
        className={style.unitPriceInput}
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        aria-label={caption}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commitDraft}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
      {i18n.t("owner:plans.won")}
    </label>
  );
};

type PlanCardProps = {
  title: string;
  name: string;
  /** assets/svg 아이콘 이름 */
  icon: string;
  description: string;
  hint: string;
  enabled: boolean;
  readOnly?: boolean;
  onEnabledChange?: (value: boolean) => void;
  usedLabel: string;
  limitLabel: string;
  unlimited: boolean;
  ratio: number;
  unitPriceCaption: string;
  unitPrice: number;
  unitPriceFallback: number;
  onUnitPriceChange?: (next: number) => void;
  totalPrice: number;
  stepper?: LimitStepperProps;
  footerAction?: React.ReactNode;
  note?: React.ReactNode;
};

const PlanCard = ({
  title,
  name,
  icon,
  description,
  hint,
  enabled,
  readOnly,
  onEnabledChange,
  usedLabel,
  limitLabel,
  unlimited,
  ratio,
  unitPriceCaption,
  unitPrice,
  unitPriceFallback,
  onUnitPriceChange,
  totalPrice,
  stepper,
  footerAction,
  note,
}: PlanCardProps) => {
  const barPct = unlimited ? 0 : Math.round(ratio * 100);
  const barTone = unlimited ? null : usageBarTone(ratio);
  return (
    <section className={`${style.card} ${enabled ? "" : style.cardOff}`}>
      <div className={style.cardHead}>
        <span className={style.cardIcon} aria-hidden="true">
          <Svg type={icon} width="18px" height="18px" />
        </span>
        <div className={style.titleRow}>
          <h3 className={style.title}>
            {title} <small>{name}</small>
          </h3>
          <span
            className={`${style.badge} ${
              enabled ? style.badgeOn : style.badgeOff
            }`}
          >
            {enabled ? i18n.t("owner:plans.inUse") : i18n.t("owner:plans.off")}
          </span>
          <PlanHint text={`${description}\n\n${hint}`} label={i18n.t("owner:plans.moduleHint", { name })} />
        </div>
        {!readOnly && onEnabledChange && (
          <div className={style.headActions}>
            <ToggleSwitch
              checked={enabled}
              ariaLabel={enabled ? i18n.t("owner:plans.turnOff", { name }) : i18n.t("owner:plans.turnOn", { name })}
              onChange={onEnabledChange}
            />
          </div>
        )}
      </div>
      <div className={style.usageBlock}>
        <div className={style.usageMain}>
          <span className={style.usageValue}>{usedLabel}</span>
          <span className={style.usageLimit}>{limitLabel}</span>
        </div>
        <div
          className={`${style.bar} ${unlimited ? style.barUnlimited : ""}`}
          {...(unlimited
            ? { "aria-hidden": true }
            : {
                role: "progressbar" as const,
                "aria-label": i18n.t("owner:plans.usageOf", { name }),
                "aria-valuemin": 0,
                "aria-valuemax": 100,
                "aria-valuenow": barPct,
              })}
        >
          {!unlimited && (
            <div
              className={`${style.barFill} ${
                barTone === "ok"
                  ? style.barOk
                  : barTone === "caution"
                    ? style.barCaution
                    : style.barWarn
              }`}
              style={{ width: `${barPct}%` }}
            />
          )}
        </div>
      </div>
      {note}
      {!readOnly && stepper && <LimitStepper {...stepper} />}
      {!readOnly && (
        <div className={style.footer}>
          <div className={style.priceEdit}>
            <UnitPriceField
              caption={unitPriceCaption}
              value={unitPrice}
              fallback={unitPriceFallback}
              onChange={(next) => onUnitPriceChange?.(next)}
            />
            <div className={style.priceTotal}>
              <span className={style.priceLabel}>{i18n.t("owner:plans.total")}</span>
              <span className={style.price}>{formatKrw(totalPrice)}</span>
            </div>
          </div>
          {footerAction}
        </div>
      )}
    </section>
  );
};

const PlansTab = ({ academyData, setAcademyData, readOnly }: Props) => {
  const { AcademyAPI } = useAPIv2();
  const [plans, setPlans] = useState<TAcademyPlans | null>(null);
  const [usage, setUsage] = useState<TAcademyPlanUsage | null>(null);
  const [price, setPrice] = useState<TAcademyPlanPrice | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const result = await AcademyAPI.RAcademyPlans({
      params: { academyId: academyData.academyId },
    });
    setPlans(result.plans);
    setUsage(result.usage);
    setPrice(result.price);
    if (result.academy && setAcademyData) {
      setAcademyData((prev: TAcademy) => ({ ...prev, ...result.academy }));
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        await load();
      } catch (err) {
        if (!cancelled) ALERT_ERROR(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [academyData.academyId]);

  const save = async (
    data: Parameters<typeof AcademyAPI.UAcademyPlans>[0]["data"],
    silent = true
  ) => {
    try {
      const result = await AcademyAPI.UAcademyPlans({
        params: { academyId: academyData.academyId },
        data,
      });
      setPlans(result.plans);
      setPrice(result.price);
      if (setAcademyData) {
        setAcademyData(result.academy);
      }
      if (!silent) alert(i18n.t("owner:saved"));
      await load();
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  if (loading || !plans || !usage) {
    return <div className={style.root}>{i18n.t("owner:loading")}</div>;
  }

  const storageCats = (usage.storageCategories || []).filter(
    (c) => c.totalBytes > 0
  );
  const maxCatBytes = Math.max(1, ...storageCats.map((c) => c.totalBytes));
  const altUnitPrice = plans.alt.unitPrice ?? SEAT_UNIT_PRICE;
  const shiftUnitPrice = plans.shift.unitPrice ?? STORAGE_UNIT_PRICE;
  const ctrlUnitPrice = plans.ctrl.unitPrice ?? TOKEN_UNIT_PRICE;
  const shiftGiB =
    plans.shift.storageLimitBytes == null
      ? null
      : Math.max(1, bytesToGiB(plans.shift.storageLimitBytes));
  const altRatio = usageRatio(usage.seats, plans.alt.seasonSeatLimit);

  return (
    <div className={style.root}>
      {!readOnly && (
        <PageActions>
          <PlanHint
            align="left"
            label={i18n.t("owner:plans.guideLabel")}
            text={i18n.t("owner:plans.guide")}
          />
        </PageActions>
      )}
      <div className={style.grid}>
        <PlanCard
          title={i18n.t("owner:plans.alt.name")}
          name="ALT"
          icon="users"
          description={i18n.t("owner:plans.alt.desc")}
          hint={i18n.t("owner:plans.hint.alt")}
          enabled={plans.alt.enabled}
          readOnly={readOnly}
          onEnabledChange={(value) => save({ alt: { enabled: value } }, false)}
          usedLabel={i18n.t(usage.seats === 1 ? "owner:plans.seatsOne" : "owner:plans.seatsMany", { n: usage.seats.toLocaleString(intlLocale()) })}
          limitLabel={
            plans.alt.seasonSeatLimit != null
              ? i18n.t(plans.alt.seasonSeatLimit === 1 ? "owner:plans.seatsLimitOne" : "owner:plans.seatsLimitMany", { n: plans.alt.seasonSeatLimit.toLocaleString(intlLocale()) })
              : i18n.t("owner:plans.noLimit")
          }
          unlimited={plans.alt.seasonSeatLimit == null}
          ratio={altRatio}
          unitPriceCaption={i18n.t("owner:plans.alt.per")}
          unitPrice={altUnitPrice}
          unitPriceFallback={SEAT_UNIT_PRICE}
          onUnitPriceChange={(next) => save({ alt: { unitPrice: next } })}
          totalPrice={
            price?.alt ??
            priceForLimit(plans.alt.seasonSeatLimit, SEAT_UNIT, altUnitPrice)
          }
          stepper={{
            label: i18n.t("owner:plans.alt.limit"),
            value: plans.alt.seasonSeatLimit,
            suffix: i18n.t("owner:plans.alt.suffix"),
            fineStep: 1,
            coarseStep: SEAT_UNIT,
            coarseDownLabel: "100",
            coarseUpLabel: "100",
            onChange: (next) => save({ alt: { seasonSeatLimit: next } }),
          }}
        />
        <PlanCard
          title={i18n.t("owner:plans.shift.name")}
          name="SHIFT"
          icon="archive"
          description={i18n.t("owner:plans.shift.desc")}
          hint={i18n.t("owner:plans.hint.shift")}
          enabled={plans.shift.enabled}
          readOnly={readOnly}
          onEnabledChange={(value) =>
            save({ shift: { enabled: value } }, false)
          }
          usedLabel={formatBytes(usage.storageBytes)}
          limitLabel={
            plans.shift.storageLimitBytes != null
              ? `/ ${formatBytes(plans.shift.storageLimitBytes)}`
              : i18n.t("owner:plans.noLimit")
          }
          unlimited={plans.shift.storageLimitBytes == null}
          ratio={usageRatio(usage.storageBytes, plans.shift.storageLimitBytes)}
          unitPriceCaption={i18n.t("owner:plans.shift.per")}
          unitPrice={shiftUnitPrice}
          unitPriceFallback={STORAGE_UNIT_PRICE}
          onUnitPriceChange={(next) => save({ shift: { unitPrice: next } })}
          totalPrice={
            price?.shift ??
            priceForLimit(
              plans.shift.storageLimitBytes,
              STORAGE_UNIT_BYTES,
              shiftUnitPrice
            )
          }
          stepper={{
            label: i18n.t("owner:plans.shift.limit"),
            value: shiftGiB,
            suffix: "GB",
            fineStep: 1,
            coarseStep: 100,
            coarseDownLabel: "100GB",
            coarseUpLabel: "100GB",
            onChange: (next) =>
              save({
                shift: {
                  storageLimitBytes: next == null ? null : giBToBytes(next),
                },
              }),
          }}
        />
        <PlanCard
          title={i18n.t("owner:plans.ctrl.name")}
          name="CTRL"
          icon="chatBubble"
          description={
            academyData.aiKeySource === "academy"
              ? i18n.t("owner:plans.ctrl.ownKey")
              : i18n.t("owner:plans.ctrl.desc")
          }
          hint={i18n.t("owner:plans.hint.ctrl")}
          enabled={plans.ctrl.enabled}
          readOnly={readOnly}
          onEnabledChange={(value) => save({ ctrl: { enabled: value } }, false)}
          usedLabel={`${formatAltCount(tokensToAlts(usage.tokens))} Alt`}
          limitLabel={
            plans.ctrl.tokenLimit != null
              ? i18n.t("owner:plans.altLimit", { n: formatAltCount(tokensToAltLimit(plans.ctrl.tokenLimit) ?? 0) })
              : academyData.aiKeySource === "academy"
              ? i18n.t("owner:plans.ctrl.noLimitMonth")
              : i18n.t("owner:plans.ctrl.unset")
          }
          unlimited={plans.ctrl.tokenLimit == null}
          ratio={usageRatio(usage.tokens, plans.ctrl.tokenLimit)}
          unitPriceCaption={i18n.t("owner:plans.perAlt", { n: TOKEN_UNIT_ALTS.toLocaleString(intlLocale()) })}
          unitPrice={ctrlUnitPrice}
          unitPriceFallback={TOKEN_UNIT_PRICE}
          onUnitPriceChange={(next) => save({ ctrl: { unitPrice: next } })}
          totalPrice={
            price?.ctrl ??
            priceForLimit(plans.ctrl.tokenLimit, TOKEN_UNIT, ctrlUnitPrice)
          }
          note={<CtrlNote plans={plans} usedTokens={usage.tokens} showPrice={!readOnly} />}
          stepper={{
            label: i18n.t("owner:plans.ctrl.limit"),
            value: tokensToAltLimit(plans.ctrl.tokenLimit),
            suffix: "Alt",
            fineStep: 1,
            coarseStep: TOKEN_UNIT_ALTS,
            coarseDownLabel: i18n.t("owner:plans.ctrl.coarse"),
            coarseUpLabel: i18n.t("owner:plans.ctrl.coarse"),
            onChange: (next) =>
              save({
                ctrl: { tokenLimit: next == null ? null : altsToTokens(next) },
              }),
          }}
          footerAction={
            !readOnly ? (
              <button
                type="button"
                className={style.resetBtn}
                aria-label={i18n.t("owner:plans.ctrl.resetAria")}
                onClick={() => {
                  if (!window.confirm(i18n.t("owner:plans.confirmReset"))) return;
                  save({ ctrl: { resetUsage: true } }, false);
                }}
              >
                <Svg type="refresh" width="14px" height="14px" />
                {i18n.t("owner:plans.reset")}
              </button>
            ) : null
          }
        />
      </div>
      {plans.shift.enabled && storageCats.length > 0 && (
        <section className={style.breakdown} aria-label={i18n.t("owner:plans.breakdown")}>
          <h3 className={style.breakdownTitle}>
            {i18n.t("owner:plans.breakdown")}
            <span className={style.breakdownMeta}>
              {i18n.t(storageCats.length === 1 ? "owner:plans.itemCountOne" : "owner:plans.itemCountMany", { n: storageCats.length })}
            </span>
          </h3>
          <ul className={style.catList}>
            {storageCats.map((cat) => (
              <li key={cat.name} className={style.catRow}>
                <span className={style.catName}>{storageCategoryLabel(cat.key, cat.name)}</span>
                <div className={style.catBar} aria-hidden="true">
                  <div
                    className={style.catFill}
                    style={{
                      width: `${Math.round(
                        (cat.totalBytes / maxCatBytes) * 100
                      )}%`,
                    }}
                  />
                </div>
                <span className={style.catSize}>
                  {formatBytes(cat.totalBytes)}
                  <span className={style.catCount}>
                    {i18n.t(cat.count === 1 ? "owner:plans.fileCountOne" : "owner:plans.fileCountMany", { n: cat.count.toLocaleString(intlLocale()) })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(!readOnly || plans.ctrl.enabled) && <AiModelUsage academyId={academyData.academyId} />}
      {!readOnly && <AiCostReport academyId={academyData.academyId} />}
    </div>
  );
};

export default PlansTab;
