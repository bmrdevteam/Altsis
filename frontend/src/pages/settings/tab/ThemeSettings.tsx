import i18n from "../../../i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useTheme, ThemeMode } from "../../../contexts/themeContext";
import { DesignStyle } from "../../../utils/designStyle";
import { generateThemeColors } from "../../../utils/themeGenerator";
import {
  CustomTheme,
  MAX_CUSTOM_THEMES,
  STARTER_PALETTES,
  StarterPalette,
  starterPaletteName,
  canAddTheme,
  duplicateTheme,
  removeTheme,
  replaceTheme,
  themeFromStarter,
} from "../../../utils/themeLibrary";
import useAPIv2 from "../../../hooks/useAPIv2";
import style from "../../../style/pages/settings/settings.module.scss";
import themeStyle from "./themeSettings.module.scss";
import CustomThemeEditor from "./theme/CustomThemeEditor";
import ThemeMockup from "./theme/ThemeMockup";
import { useThemeAutoSave } from "./theme/useThemeAutoSave";
import { applySavedTheme } from "../../../contexts/useServerTheme";

type ThemeSavePayload = {
  selectedTheme?: string;
  customThemes?: CustomTheme[];
  activeCustomThemeId?: string;
};

// 이름·설명은 그릴 때 사전(settings:theme.preset.<mode>, theme.style.<value>)에서 찾는다.
const presetOptions: { mode: Exclude<ThemeMode, "custom"> }[] = [
  { mode: "light" },
  { mode: "dark" },
  { mode: "system" },
  { mode: "high-contrast" },
  { mode: "sepia" },
  { mode: "warm" },
];

const styleOptions: { value: DesignStyle }[] = [{ value: "classic" }, { value: "modern" }];

const ThemeSettings = () => {
  const {
    theme,
    setTheme,
    customThemes,
    activeCustomThemeId,
    setCustomThemes,
    designStyle,
    setDesignStyle,
  } = useTheme();
  const { ThemeSettingsAPI } = useAPIv2();
  const [loaded, setLoaded] = useState(false);
  const [showStarters, setShowStarters] = useState(false);

  const saveThemes = useCallback(
    (data: ThemeSavePayload) => ThemeSettingsAPI.UThemeSettings({ data }),
    [ThemeSettingsAPI]
  );
  const autoSave = useThemeAutoSave<ThemeSavePayload>(saveThemes);

  // Load theme settings from backend on mount
  useEffect(() => {
    ThemeSettingsAPI.RThemeSettings()
      .then((saved) => applySavedTheme(saved, { setTheme, setDesignStyle, setCustomThemes }))
      .catch((err) => {
        // 서버에 닿지 못하면 이 기기에 저장된 값으로 보여 준다
        console.warn("[theme] failed to load theme settings from the server", err);
      })
      .finally(() => setLoaded(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const activeTheme =
    customThemes.find((t) => t.id === activeCustomThemeId) ?? customThemes[0];

  const starterPreviews = useMemo(
    () =>
      STARTER_PALETTES.map((starter) => ({
        starter,
        colors: generateThemeColors(starter.primary, starter.recipe),
      })),
    []
  );

  /** 목록·선택을 바꾸고 화면에 바로 적용한 뒤 서버에 저장 */
  const commitThemes = (themes: CustomTheme[], activeId: string) => {
    setCustomThemes(themes, activeId);
    if (theme !== "custom") setTheme("custom");
    autoSave.schedule({
      selectedTheme: "custom",
      customThemes: themes,
      activeCustomThemeId: activeId,
    });
  };

  const handlePresetSelect = (mode: Exclude<ThemeMode, "custom">) => {
    setTheme(mode);
    autoSave.schedule({ selectedTheme: mode });
  };

  const handleStyleSelect = (value: DesignStyle) => {
    setDesignStyle(value);
    ThemeSettingsAPI.UThemeSettings({
      data: { designStyle: value },
    }).catch((err) => {
      // 이 기기에는 이미 저장됨(localStorage)
      console.warn("[theme] failed to save the design style to the server", err);
    });
  };

  const handleSelectCustom = (id: string) => {
    setShowStarters(false);
    commitThemes(customThemes, id);
  };

  const handleCreateFromStarter = (starter: StarterPalette) => {
    if (!canAddTheme(customThemes)) return;
    const created = themeFromStarter(starter, customThemes);
    setShowStarters(false);
    commitThemes([...customThemes, created], created.id);
  };

  const handleChangeActive = (patch: Partial<Omit<CustomTheme, "id">>) =>
    commitThemes(
      replaceTheme(customThemes, activeTheme.id, patch),
      activeTheme.id
    );

  const handleDuplicate = () => {
    if (!canAddTheme(customThemes)) return;
    const copy = duplicateTheme(activeTheme, customThemes);
    commitThemes([...customThemes, copy], copy.id);
  };

  const handleDelete = () => {
    if (!window.confirm(i18n.t("settings:theme.confirmDelete", { name: activeTheme.name }))) return;
    const next = removeTheme(customThemes, activeTheme.id, activeTheme.id);
    commitThemes(next.themes, next.activeId);
  };

  if (!loaded) return null;

  return (
    <div className={style.settings_container}>
      <div className={style.container_title}>{i18n.t("settings:theme.styleTitle")}</div>
      <p className={themeStyle.sectionHint}>
        {i18n.t("settings:theme.styleHint")}
      </p>
      <div className={themeStyle.themeGrid}>
        {styleOptions.map((opt) => (
          <button
            key={opt.value}
            className={`${themeStyle.themeCard} ${
              designStyle === opt.value ? themeStyle.active : ""
            }`}
            onClick={() => handleStyleSelect(opt.value)}
            type="button"
            aria-pressed={designStyle === opt.value}
          >
            <div
              className={`${themeStyle.preview} ${themeStyle.stylePreview} ${
                themeStyle[`stylePreview_${opt.value}`]
              }`}
            >
              <div className={themeStyle.previewContent}>
                <div className={themeStyle.stylePreviewBand} />
                <div className={themeStyle.stylePreviewCard} />
              </div>
            </div>
            <div className={themeStyle.cardInfo}>
              <span className={themeStyle.cardLabel}>{i18n.t(`settings:theme.style.${opt.value}.label` as const)}</span>
              <span className={themeStyle.cardDesc}>{i18n.t(`settings:theme.style.${opt.value}.description` as const)}</span>
            </div>
          </button>
        ))}
      </div>

      <div className={style.container_title} style={{ marginTop: 28 }}>
        {i18n.t("settings:theme.colorTitle")}
      </div>

      {/* Preset themes */}
      <div className={themeStyle.themeGrid}>
        {presetOptions.map((opt) => (
          <button
            key={opt.mode}
            className={`${themeStyle.themeCard} ${
              theme === opt.mode ? themeStyle.active : ""
            }`}
            onClick={() => handlePresetSelect(opt.mode)}
            type="button"
            aria-pressed={theme === opt.mode}
          >
            <div
              className={`${themeStyle.preview} ${
                themeStyle[`preview_${opt.mode.replace("-", "_")}`] ?? ""
              }`}
            >
              <div className={themeStyle.previewBar} />
              <div className={themeStyle.previewContent}>
                <div className={themeStyle.previewLine} />
                <div className={themeStyle.previewLineShort} />
              </div>
            </div>
            <div className={themeStyle.cardInfo}>
              <span className={themeStyle.cardLabel}>{i18n.t(`settings:theme.preset.${opt.mode}.label` as const)}</span>
              <span className={themeStyle.cardDesc}>{i18n.t(`settings:theme.preset.${opt.mode}.description` as const)}</span>
            </div>
          </button>
        ))}
      </div>

      <div className={style.container_title} style={{ marginTop: 28 }}>
        {i18n.t("settings:theme.mineTitle")}
      </div>
      <p className={themeStyle.sectionHint}>
        {i18n.t("settings:theme.mineHint", { n: MAX_CUSTOM_THEMES })}
      </p>
      <div className={themeStyle.themeGrid}>
        {customThemes.map((t) => {
          const selected = theme === "custom" && t.id === activeTheme.id;
          return (
            <button
              key={t.id}
              className={`${themeStyle.themeCard} ${
                selected ? themeStyle.active : ""
              }`}
              onClick={() => handleSelectCustom(t.id)}
              type="button"
              aria-pressed={selected}
            >
              <ThemeMockup colors={t.colors} compact />
              <div className={themeStyle.cardInfo}>
                <span className={themeStyle.cardLabel}>{t.name}</span>
                <span className={themeStyle.cardDesc}>
                  {selected ? i18n.t("settings:theme.inUse") : i18n.t("settings:theme.tapToUse")}
                </span>
              </div>
            </button>
          );
        })}
        <button
          className={`${themeStyle.themeCard} ${themeStyle.addCard} ${
            showStarters ? themeStyle.active : ""
          }`}
          onClick={() => setShowStarters((v) => !v)}
          type="button"
          disabled={!canAddTheme(customThemes)}
          aria-expanded={showStarters}
        >
          <span className={themeStyle.addIcon} aria-hidden>
            +
          </span>
          <span className={themeStyle.cardLabel}>{i18n.t("settings:theme.newTheme")}</span>
          <span className={themeStyle.cardDesc}>
            {canAddTheme(customThemes)
              ? i18n.t("settings:theme.fromStarter")
              : i18n.t("settings:theme.maxReached", { n: MAX_CUSTOM_THEMES })}
          </span>
        </button>
      </div>

      {showStarters && (
        <section
          className={themeStyle.starterPanel}
          aria-label={i18n.t("settings:theme.starterAria")}
        >
          <div className={themeStyle.editorTitle}>
            {i18n.t("settings:theme.starterTitle")}
          </div>
          <p className={themeStyle.roleHint}>
            {i18n.t("settings:theme.starterHint")}
          </p>
          <div className={themeStyle.themeGrid}>
            {starterPreviews.map(({ starter, colors }) => (
              <button
                key={starter.id}
                type="button"
                className={themeStyle.themeCard}
                onClick={() => handleCreateFromStarter(starter)}
              >
                <ThemeMockup colors={colors} compact />
                <div className={themeStyle.cardInfo}>
                  <span className={themeStyle.cardLabel}>{starterPaletteName(starter)}</span>
                  <span className={themeStyle.cardDesc}>
                    {starter.recipe.base === "dark"
                      ? i18n.t("settings:theme.darkBase")
                      : i18n.t("settings:theme.lightBase")}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {theme === "custom" && !showStarters && (
        <CustomThemeEditor
          theme={activeTheme}
          canDelete={customThemes.length > 1}
          canDuplicate={canAddTheme(customThemes)}
          saveStatus={autoSave.status}
          onChange={handleChangeActive}
          onDuplicate={handleDuplicate}
          onDelete={handleDelete}
          onRetrySave={autoSave.retry}
        />
      )}
    </div>
  );
};

export default ThemeSettings;
