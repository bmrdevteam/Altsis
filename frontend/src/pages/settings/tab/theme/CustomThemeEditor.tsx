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

const baseOptions: { value: ThemeBase; label: string }[] = [
  { value: "light", label: "밝게" },
  { value: "dark", label: "어둡게" },
];

const tintOptions: { value: ThemeTint; label: string }[] = [
  { value: "soft", label: "은은하게" },
  { value: "normal", label: "보통" },
  { value: "strong", label: "진하게" },
];

const detailGroups: {
  title: string;
  fields: { key: keyof CustomThemeColors; label: string; hint: string }[];
}[] = [
  {
    title: "바탕",
    fields: [
      { key: "backgroundColor", label: "배경", hint: "페이지 전체 바탕" },
      {
        key: "componentColor",
        label: "카드·패널",
        hint: "카드·사이드바·입력칸",
      },
    ],
  },
  {
    title: "글자",
    fields: [
      { key: "textColor", label: "글자·아이콘", hint: "제목·본문·메뉴 대부분" },
    ],
  },
  {
    title: "강조",
    fields: [
      { key: "primaryColor", label: "주 색상", hint: "버튼·포커스 테두리" },
      {
        key: "accentColor",
        label: "하이라이트",
        hint: "링크·선택·체크·진행 막대",
      },
    ],
  },
  {
    title: "상태",
    fields: [
      { key: "successColor", label: "성공", hint: "완료·성공 표시" },
      { key: "errorColor", label: "오류", hint: "오류·경고 표시" },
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
    <section className={themeStyle.customEditor} aria-label="테마 편집">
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
          aria-label="테마 이름"
        />
        <div className={themeStyle.editorTools}>
          <SaveIndicator status={saveStatus} onRetry={onRetrySave} />
          <button
            type="button"
            className={themeStyle.ghostBtn}
            onClick={onDuplicate}
            disabled={!canDuplicate}
            title={canDuplicate ? undefined : "테마를 더 만들 수 없습니다"}
          >
            복제
          </button>
          <button
            type="button"
            className={`${themeStyle.ghostBtn} ${themeStyle.dangerBtn}`}
            onClick={onDelete}
            disabled={!canDelete}
            title={canDelete ? undefined : "테마는 하나 이상 있어야 합니다"}
          >
            삭제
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
          간단하게
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "detail"}
          className={mode === "detail" ? themeStyle.modeTabActive : ""}
          onClick={() => setMode("detail")}
        >
          세부 조정
        </button>
      </div>

      {mode === "simple" ? (
        <div className={themeStyle.simpleEditor}>
          {!theme.recipe && (
            <p className={themeStyle.roleHint}>
              세부 조정한 색이 있어요. 여기서 고르면 7가지 색이 다시
              만들어집니다.
            </p>
          )}

          <div className={themeStyle.stepRow}>
            <span className={themeStyle.stepLabel}>1. 대표 색</span>
            <div
              className={themeStyle.swatchRow}
              role="radiogroup"
              aria-label="대표 색"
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
              <div className={themeStyle.swatchCustom} title="다른 색 고르기">
                <ColorPicker
                  value={theme.colors.primaryColor}
                  onChange={(c) => regenerate(c, recipe)}
                />
              </div>
            </div>
          </div>

          <div className={themeStyle.stepRow}>
            <span className={themeStyle.stepLabel}>2. 바탕</span>
            <Segmented
              label="바탕 밝기"
              options={baseOptions}
              value={theme.recipe?.base}
              onSelect={(base) =>
                regenerate(theme.colors.primaryColor, { ...recipe, base })
              }
            />
          </div>

          <div className={themeStyle.stepRow}>
            <span className={themeStyle.stepLabel}>3. 색감</span>
            <Segmented
              label="색감 세기"
              options={tintOptions}
              value={theme.recipe?.tint}
              onSelect={(tint) =>
                regenerate(theme.colors.primaryColor, { ...recipe, tint })
              }
            />
          </div>
        </div>
      ) : (
        <div className={themeStyle.detailEditor}>
          {detailGroups.map((group) => (
            <div key={group.title} className={themeStyle.detailGroup}>
              <div className={themeStyle.detailGroupTitle}>{group.title}</div>
              {group.fields.map((field) => (
                <div key={field.key} className={themeStyle.detailField}>
                  <ColorPicker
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
              ? `읽기 어려운 곳이 ${failing.length}군데 있어요`
              : "글자가 잘 읽히는 테마예요"}
          </span>
          {failing.length > 0 && (
            <button
              type="button"
              className={themeStyle.fixBtn}
              onClick={() => onChange({ colors: makeReadable(theme.colors) })}
            >
              자동으로 고치기
            </button>
          )}
        </div>
        <ul className={themeStyle.readabilityList}>
          {checks.map((c) => (
            <li key={c.id} className={c.ok ? "" : themeStyle.checkFail}>
              <span aria-hidden>{c.ok ? "✓" : "!"}</span>
              {c.label}
              <span className={themeStyle.checkRatio}>
                {c.ratio.toFixed(1)} : 1 (기준 {c.min})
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
        저장하지 못했어요
        <button type="button" onClick={onRetry}>
          다시 시도
        </button>
      </span>
    );
  }
  return (
    <span className={themeStyle.saveState} role="status">
      {status === "saving" ? "저장 중…" : "자동 저장됨"}
    </span>
  );
}

export default CustomThemeEditor;
