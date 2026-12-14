import { useCallback, useEffect, useMemo, useState } from "react";
import { useTheme, ThemeMode } from "../../../contexts/themeContext";
import { DesignStyle, isDesignStyle } from "../../../utils/designStyle";
import { generateThemeColors } from "../../../utils/themeGenerator";
import {
  CustomTheme,
  MAX_CUSTOM_THEMES,
  STARTER_PALETTES,
  StarterPalette,
  canAddTheme,
  duplicateTheme,
  normalizeCustomThemes,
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

type ThemeSavePayload = {
  selectedTheme?: string;
  customThemes?: CustomTheme[];
  activeCustomThemeId?: string;
};

const presetOptions: {
  mode: Exclude<ThemeMode, "custom">;
  label: string;
  description: string;
}[] = [
  {
    mode: "light",
    label: "라이트",
    description: "밝은 배경에 어두운 텍스트",
  },
  {
    mode: "dark",
    label: "다크",
    description: "어두운 배경에 밝은 텍스트",
  },
  {
    mode: "system",
    label: "시스템",
    description: "기기의 테마를 따라갑니다",
  },
  {
    mode: "high-contrast",
    label: "고대비",
    description: "강한 명암비로 가독성 향상",
  },
  {
    mode: "sepia",
    label: "세피아",
    description: "따뜻한 톤으로 눈의 피로 감소",
  },
  {
    mode: "warm",
    label: "따뜻한 남색",
    description: "따뜻한 종이색 바탕과 남색",
  },
];

const styleOptions: {
  value: DesignStyle;
  label: string;
  description: string;
}[] = [
  {
    value: "classic",
    label: "기본",
    description: "지금까지 쓰던 모양",
  },
  {
    value: "modern",
    label: "새 디자인 (베타)",
    description: "둥근 카드, 색 머리 띠, 한 줄 필터",
  },
];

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
      .then((saved) => {
        if (saved.selectedTheme) {
          setTheme(saved.selectedTheme as ThemeMode);
        }
        if (isDesignStyle(saved.designStyle)) {
          setDesignStyle(saved.designStyle);
        }
        // 예전 서버는 customThemes 없이 colors만 준다 → 「내 테마」 하나로
        setCustomThemes(
          normalizeCustomThemes(saved.customThemes, saved.colors),
          saved.activeCustomThemeId
        );
      })
      .catch((err) => {
        // 서버에 닿지 못하면 이 기기에 저장된 값으로 보여 준다
        console.warn("[theme] 서버 테마 설정을 불러오지 못했습니다", err);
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
      console.warn("[theme] 화면 모양을 서버에 저장하지 못했습니다", err);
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
    if (!window.confirm(`「${activeTheme.name}」 테마를 삭제할까요?`)) return;
    const next = removeTheme(customThemes, activeTheme.id, activeTheme.id);
    commitThemes(next.themes, next.activeId);
  };

  if (!loaded) return null;

  return (
    <div className={style.settings_container}>
      <div className={style.container_title}>스타일</div>
      <p className={themeStyle.sectionHint}>
        화면 모양입니다. 아래 색 테마와 따로 고를 수 있어요.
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
              <span className={themeStyle.cardLabel}>{opt.label}</span>
              <span className={themeStyle.cardDesc}>{opt.description}</span>
            </div>
          </button>
        ))}
      </div>

      <div className={style.container_title} style={{ marginTop: 28 }}>
        색 테마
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
              <span className={themeStyle.cardLabel}>{opt.label}</span>
              <span className={themeStyle.cardDesc}>{opt.description}</span>
            </div>
          </button>
        ))}
      </div>

      <div className={style.container_title} style={{ marginTop: 28 }}>
        내 테마
      </div>
      <p className={themeStyle.sectionHint}>
        직접 만든 색 테마입니다. 여러 개 만들어 두고 골라 쓸 수 있어요. (최대{" "}
        {MAX_CUSTOM_THEMES}개)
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
                  {selected ? "사용 중 · 아래에서 고치기" : "눌러서 사용"}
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
          <span className={themeStyle.cardLabel}>새 테마</span>
          <span className={themeStyle.cardDesc}>
            {canAddTheme(customThemes)
              ? "추천 색에서 시작"
              : `최대 ${MAX_CUSTOM_THEMES}개까지`}
          </span>
        </button>
      </div>

      {showStarters && (
        <section
          className={themeStyle.starterPanel}
          aria-label="새 테마 시작점"
        >
          <div className={themeStyle.editorTitle}>
            어떤 느낌으로 시작할까요?
          </div>
          <p className={themeStyle.roleHint}>
            하나를 고르면 바로 만들어집니다. 색은 나중에 얼마든지 바꿀 수
            있어요.
          </p>
          <div className={themeStyle.themeGrid}>
            {starterPreviews.map(({ starter, colors }) => (
              <button
                key={starter.name}
                type="button"
                className={themeStyle.themeCard}
                onClick={() => handleCreateFromStarter(starter)}
              >
                <ThemeMockup colors={colors} compact />
                <div className={themeStyle.cardInfo}>
                  <span className={themeStyle.cardLabel}>{starter.name}</span>
                  <span className={themeStyle.cardDesc}>
                    {starter.recipe.base === "dark"
                      ? "어두운 바탕"
                      : "밝은 바탕"}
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
