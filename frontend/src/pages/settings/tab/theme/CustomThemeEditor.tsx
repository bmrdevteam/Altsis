import i18n from "../../../../i18n";
import { countKey } from "../../../../i18n/countKey";
import { useEffect, useMemo, useState } from "react";
import ColorPicker from "../../../../components/colorPicker/ColorPicker";
import {
  CustomThemeColors,
  ThemeBase,
  ThemeRecipe,
  ThemeTint,
  checkReadability,
  generateThemeColors,
  guessRecipe,
  makeReadable,
} from "../../../../utils/themeGenerator";
import {
  CustomTheme,
  MAX_THEME_NAME_LENGTH,
  QUICK_PRIMARY_COLORS,
} from "../../../../utils/themeLibrary";
import themeStyle from "../themeSettings.module.scss";
import ThemeMockup from "./ThemeMockup";
import { SaveStatus } from "./useThemeAutoSave";

type EditorMode = "simple" | "detail";

const baseOptions = (): { value: ThemeBase; label: string }[] => [
  { value: "light", label: i18n.t("settings:theme.editor.base.light") },
  { value: "dark", label: i18n.t("settings:theme.editor.base.dark") },
];

const tintOptions = (): { value: ThemeTint; label: string }[] => [
  { value: "soft", label: i18n.t("settings:theme.editor.tint.soft") },
  { value: "normal", label: i18n.t("settings:theme.editor.tint.normal") },
  { value: "strong", label: i18n.t("settings:theme.editor.tint.strong") },
];

const detailGroups = (): {
  title: string;
  fields: { key: keyof CustomThemeColors; label: string; hint: string }[];
}[] => [
  {
    title: i18n.t("settings:theme.editor.group.surface"),
    fields: [
      { key: "backgroundColor", label: i18n.t("settings:theme.editor.field.backgroundColor.label"), hint: i18n.t("settings:theme.editor.field.backgroundColor.hint") },
      {
        key: "componentColor",
        label: i18n.t("settings:theme.editor.field.componentColor.label"), hint: i18n.t("settings:theme.editor.field.componentColor.hint"),
      },
    ],
  },
  {
    title: i18n.t("settings:theme.editor.group.text"),
    fields: [
      { key: "textColor", label: i18n.t("settings:theme.editor.field.textColor.label"), hint: i18n.t("settings:theme.editor.field.textColor.hint") },
    ],
  },
  {
    title: i18n.t("settings:theme.editor.group.emphasis"),
    fields: [
      { key: "primaryColor", label: i18n.t("settings:theme.editor.field.primaryColor.label"), hint: i18n.t("settings:theme.editor.field.primaryColor.hint") },
      {
        key: "accentColor",
        label: i18n.t("settings:theme.editor.field.accentColor.label"), hint: i18n.t("settings:theme.editor.field.accentColor.hint"),
      },
    ],
  },
  {
    title: i18n.t("settings:theme.editor.group.status"),
    fields: [
      { key: "successColor", label: i18n.t("settings:theme.editor.field.successColor.label"), hint: i18n.t("settings:theme.editor.field.successColor.hint") },
      { key: "errorColor", label: i18n.t("settings:theme.editor.field.errorColor.label"), hint: i18n.t("settings:theme.editor.field.errorColor.hint") },
    ],
  },
];

type Props = {
  theme: CustomTheme;
  canDelete: boolean;
  canDuplicate: boolean;
  saveStatus: SaveStatus;
  onChange: (patch: Partial<Omit<CustomTheme, "id">>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onRetrySave: () => void;
};

/** 고른 사용자 정의 테마 하나를 고치는 칸 */
const CustomThemeEditor = ({
  theme,
  canDelete,
  canDuplicate,
  saveStatus,
  onChange,
  onDuplicate,
  onDelete,
  onRetrySave,
}: Props) => {
  const [mode, setMode] = useState<EditorMode>(
    theme.recipe ? "simple" : "detail"
  );
  const [nameDraft, setNameDraft] = useState(theme.name);

  // 다른 테마를 고르면 그 테마에 맞게 처음 상태로
  useEffect(() => {
    setMode(theme.recipe ? "simple" : "detail");
    setNameDraft(theme.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme.id]);

  const recipe: ThemeRecipe = theme.recipe ?? guessRecipe(theme.colors);
  const checks = useMemo(() => checkReadability(theme.colors), [theme.colors]);
  const failing = checks.filter((c) => !c.ok);

  const regenerate = (primary: string, next: ThemeRecipe) =>
    onChange({ colors: generateThemeColors(primary, next), recipe: next });

  const commitName = () => {
    const trimmed = nameDraft.trim().slice(0, MAX_THEME_NAME_LENGTH);
    if (!trimmed) {
      setNameDraft(theme.name);
      return;
    }
    setNameDraft(trimmed);
    if (trimmed !== theme.name) onChange({ name: trimmed });
  };

  const handleDetailColor = (key: keyof CustomThemeColors, value: string) =>
    onChange({ colors: { ...theme.colors, [key]: value }, recipe: null });

  return (
    <section className={themeStyle.customEditor} aria-label={i18n.t("settings:theme.editor.aria")}>
      <div className={themeStyle.editorHeader}>
        <input
          className={themeStyle.nameInput}
          value={nameDraft}
          maxLength={MAX_THEME_NAME_LENGTH}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setNameDraft(theme.name);
              e.currentTarget.blur();
            }
          }}
          aria-label={i18n.t("settings:theme.editor.nameAria")}
        />
        <div className={themeStyle.editorTools}>
          <SaveIndicator status={saveStatus} onRetry={onRetrySave} />
          <button
            type="button"
            className={themeStyle.ghostBtn}
            onClick={onDuplicate}
            disabled={!canDuplicate}
            title={canDuplicate ? undefined : i18n.t("settings:theme.editor.cannotAdd")}
          >
            {i18n.t("settings:theme.editor.duplicate")}
          </button>
          <button
            type="button"
            className={`${themeStyle.ghostBtn} ${themeStyle.dangerBtn}`}
            onClick={onDelete}
            disabled={!canDelete}
            title={canDelete ? undefined : i18n.t("settings:theme.editor.needOne")}
          >
            {i18n.t("settings:theme.editor.delete")}
          </button>
        </div>
      </div>

      <ThemeMockup colors={theme.colors} />

      <div className={themeStyle.modeTabs} role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === "simple"}
          className={mode === "simple" ? themeStyle.modeTabActive : ""}
          onClick={() => setMode("simple")}
        >
          {i18n.t("settings:theme.editor.simple")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "detail"}
          className={mode === "detail" ? themeStyle.modeTabActive : ""}
          onClick={() => setMode("detail")}
        >
          {i18n.t("settings:theme.editor.detail")}
        </button>
      </div>

      {mode === "simple" ? (
        <div className={themeStyle.simpleEditor}>
          {!theme.recipe && (
            <p className={themeStyle.roleHint}>
              {i18n.t("settings:theme.editor.detailNote")}
            </p>
          )}

          <div className={themeStyle.stepRow}>
            <span className={themeStyle.stepLabel}>{i18n.t("settings:theme.editor.step1")}</span>
            <div
              className={themeStyle.swatchRow}
              role="radiogroup"
              aria-label={i18n.t("settings:theme.editor.primaryAria")}
            >
              {QUICK_PRIMARY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={theme.colors.primaryColor === c}
                  aria-label={c}
                  className={`${themeStyle.swatchBtn} ${
                    theme.colors.primaryColor === c
                      ? themeStyle.swatchActive
                      : ""
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => regenerate(c, recipe)}
                />
              ))}
              <div className={themeStyle.swatchCustom} title={i18n.t("settings:theme.editor.otherColor")}>
                <ColorPicker
                  ariaLabel={i18n.t("settings:theme.editor.otherColor")}
                  value={theme.colors.primaryColor}
                  onChange={(c) => regenerate(c, recipe)}
                />
              </div>
            </div>
          </div>

          <div className={themeStyle.stepRow}>
            <span className={themeStyle.stepLabel}>{i18n.t("settings:theme.editor.step2")}</span>
            <Segmented
              label={i18n.t("settings:theme.editor.baseAria")}
              options={baseOptions()}
              value={theme.recipe?.base}
              onSelect={(base) =>
                regenerate(theme.colors.primaryColor, { ...recipe, base })
              }
            />
          </div>

          <div className={themeStyle.stepRow}>
            <span className={themeStyle.stepLabel}>{i18n.t("settings:theme.editor.step3")}</span>
            <Segmented
              label={i18n.t("settings:theme.editor.tintAria")}
              options={tintOptions()}
              value={theme.recipe?.tint}
              onSelect={(tint) =>
                regenerate(theme.colors.primaryColor, { ...recipe, tint })
              }
            />
          </div>
        </div>
      ) : (
        <div className={themeStyle.detailEditor}>
          {detailGroups().map((group) => (
            <div key={group.title} className={themeStyle.detailGroup}>
              <div className={themeStyle.detailGroupTitle}>{group.title}</div>
              {group.fields.map((field) => (
                <div key={field.key} className={themeStyle.detailField}>
                  <ColorPicker
                    ariaLabel={field.label}
                    value={theme.colors[field.key]}
                    onChange={(c) => handleDetailColor(field.key, c)}
                  />
                  <div className={themeStyle.generatedMeta}>
                    <span className={themeStyle.generatedLabel}>
                      {field.label}
                    </span>
                    <span className={themeStyle.generatedHint}>
                      {field.hint}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <div
        className={`${themeStyle.readability} ${
          failing.length ? themeStyle.readabilityWarn : ""
        }`}
      >
        <div className={themeStyle.readabilityHead}>
          <span>
            {failing.length
              ? i18n.t(countKey("settings:theme.editor.failing", failing.length), { n: failing.length })
              : i18n.t("settings:theme.editor.readable")}
          </span>
          {failing.length > 0 && (
            <button
              type="button"
              className={themeStyle.fixBtn}
              onClick={() => onChange({ colors: makeReadable(theme.colors) })}
            >
              {i18n.t("settings:theme.editor.autoFix")}
            </button>
          )}
        </div>
        <ul className={themeStyle.readabilityList}>
          {checks.map((c) => (
            <li key={c.id} className={c.ok ? "" : themeStyle.checkFail}>
              <span aria-hidden>{c.ok ? "✓" : "!"}</span>
              {c.label}
              <span className={themeStyle.checkRatio}>
                {i18n.t("settings:theme.editor.ratio", { ratio: c.ratio.toFixed(1), min: c.min })}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

function Segmented<T extends string>({
  label,
  options,
  value,
  onSelect,
}: {
  label: string;
  options: { value: T; label: string }[];
  /** 세부 조정한 테마는 아무것도 골라져 있지 않다 */
  value: T | undefined;
  onSelect: (value: T) => void;
}) {
  return (
    <div className={themeStyle.segmented} role="radiogroup" aria-label={label}>
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          className={value === opt.value ? themeStyle.segmentActive : ""}
          onClick={() => onSelect(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function SaveIndicator({
  status,
  onRetry,
}: {
  status: SaveStatus;
  onRetry: () => void;
}) {
  if (status === "idle") return null;
  if (status === "error") {
    return (
      <span className={themeStyle.saveError} role="status">
        {i18n.t("settings:theme.editor.saveFailed")}
        <button type="button" onClick={onRetry}>
          {i18n.t("settings:theme.editor.retry")}
        </button>
      </span>
    );
  }
  return (
    <span className={themeStyle.saveState} role="status">
      {status === "saving" ? i18n.t("settings:theme.editor.saving") : i18n.t("settings:theme.editor.autoSaved")}
    </span>
  );
}

export default CustomThemeEditor;
