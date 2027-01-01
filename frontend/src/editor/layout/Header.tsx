import i18n from "i18n";
import { screenParts } from "i18n/schoolTime";
import { useEffect, useState } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";
import { formListPath } from "pages/admin/forms/formTabs";
import Svg from "../../assets/svg/Svg";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";
import { useEditorSource } from "../editorSource";
import FormSettingsPopup from "./FormSettingsPopup";
import TitleEditor from "./TitleEditor";

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl+";

type HeaderButtonProps = {
  label: string;
  shortcut?: string;
  icon: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  className?: string;
};

const HeaderButton = ({
  label,
  shortcut,
  icon,
  onClick,
  disabled,
  active,
  className,
}: HeaderButtonProps) => (
  <button
    type="button"
    className={`${style.header_button} ${style.tool} ${
      active ? style.active : ""
    } ${className ?? ""}`}
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    aria-pressed={active}
    title={shortcut ? `${label} (${shortcut})` : label}
  >
    <Svg type={icon} width="18px" height="18px" />
  </button>
);

function formatSavedAgo(savedAt: number, now: number) {
  const sec = Math.max(0, Math.floor((now - savedAt) / 1000));
  if (sec < 60) return i18n.t("editor:ago.now");
  const min = Math.floor(sec / 60);
  if (min < 60) return i18n.t("editor:ago.min", { n: min });
  const at = screenParts(savedAt);
  return `${at.hour}:${String(at.minute).padStart(2, "0")}`;
}

/** "저장 중…" / "저장 안 된 변경 있음" / "저장됨 · 방금 전" */
const SaveStatus = () => {
  const isSaving = useEditorStore((s) => s.isSaving);
  const isDirty = useEditorStore((s) => s.isDirty);
  const lastSavedAt = useEditorStore((s) => s.lastSavedAt);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!lastSavedAt) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [lastSavedAt]);

  let text = "";
  let tone = "";
  if (isSaving) {
    text = i18n.t("editor:form.saving");
  } else if (isDirty) {
    text = i18n.t("editor:form.unsaved");
    tone = style.dirty;
  } else if (lastSavedAt) {
    text = i18n.t("editor:form.savedAgo", { ago: formatSavedAgo(lastSavedAt, now) });
  }

  return (
    <span
      className={`${style.save_status} ${tone}`}
      role="status"
      aria-live="polite"
    >
      {text}
    </span>
  );
};

const Header = () => {
  const navigate = useAppNavigate();
  const { FormAPI, source } = useEditorSource();
  const mode = useEditorStore((s) => s.mode);
  const isSaving = useEditorStore((s) => s.isSaving);
  const isDirty = useEditorStore((s) => s.isDirty);
  const sidebarOpen = useEditorStore((s) => s.sidebarOpen);
  const toggleMode = useEditorStore((s) => s.toggleMode);
  const setSidebarOpen = useEditorStore((s) => s.setSidebarOpen);
  const saveForm = useEditorStore((s) => s.saveForm);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const historyLen = useEditorStore((s) => s.history.length);
  const futureLen = useEditorStore((s) => s.future.length);
  const [settingsPopupActive, setSettingsPopupActive] = useState(false);

  // isDirty covers typing that has not been snapshotted yet (undo snapshots first).
  const canUndo = historyLen > 1 || isDirty;
  const canRedo = futureLen > 0;

  return (
    <div className={style.header_container}>
      <div className={style.header}>
        <button
          type="button"
          className={`${style.header_button} ${style.tool}`}
          onClick={() => (source ? source.onBack() : navigate(formListPath(useEditorStore.getState().formType)))}
          aria-label={i18n.t(source ? "common:template.copy.back" : "editor:form.toList")}
          title={i18n.t(source ? "common:template.copy.back" : "editor:form.toList")}
        >
          <Svg type={"arrowLeft"} width="20px" height="20px" />
        </button>
        <TitleEditor />

        <SaveStatus />

        <div className={style.header_actions}>
          <HeaderButton
            label={i18n.t("editor:c.undo")}
            shortcut={`${MOD}Z`}
            icon="undo"
            onClick={undo}
            disabled={!canUndo}
          />
          <HeaderButton
            label={i18n.t("editor:c.redo")}
            shortcut={isMac ? "⌘⇧Z" : "Ctrl+Shift+Z"}
            icon="redo"
            onClick={redo}
            disabled={!canRedo}
          />
          <HeaderButton
            label={i18n.t(mode === "preview" ? "editor:form.backToEdit" : "editor:c.preview")}
            icon={mode === "preview" ? "edit" : "preview"}
            onClick={toggleMode}
            active={mode === "preview"}
          />
          {!source && <HeaderButton
            label={i18n.t(isSaving ? "editor:form.savingShort" : "editor:c.save")}
            shortcut={`${MOD}S`}
            icon="save"
            onClick={() => saveForm(FormAPI)}
            disabled={isSaving}
            className={`${style.save} ${isDirty ? style.save_dirty : ""}`}
          />}
          {!source && <HeaderButton
            label={i18n.t("editor:form.settings")}
            icon="settings"
            onClick={() => setSettingsPopupActive(true)}
          />}
          {mode === "edit" && (
            <HeaderButton
              label={i18n.t(sidebarOpen ? "editor:form.sidebarClose" : "editor:form.sidebarOpen")}
              shortcut={`${MOD}\\`}
              icon="menu"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              active={sidebarOpen}
            />
          )}
          {source?.saveButton({ onClick: () => saveForm(FormAPI), disabled: isSaving })}
        </div>
      </div>
      {settingsPopupActive && (
        <FormSettingsPopup setState={setSettingsPopupActive} />
      )}
    </div>
  );
};

export default Header;
