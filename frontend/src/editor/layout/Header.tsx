import { useEffect, useState } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";
import Svg from "../../assets/svg/Svg";
import style from "../editor.module.scss";
import useEditorStore from "../store/useEditorStore";
import useAPIv2 from "hooks/useAPIv2";
import FormSettingsPopup from "./FormSettingsPopup";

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
    className={`${style.header_button} ${style.tool} ${active ? style.active : ""} ${className ?? ""}`}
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
  if (sec < 60) return "방금 전";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}분 전`;
  const d = new Date(savedAt);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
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
    text = "저장 중…";
  } else if (isDirty) {
    text = "저장 안 된 변경 있음";
    tone = style.dirty;
  } else if (lastSavedAt) {
    text = `저장됨 · ${formatSavedAgo(lastSavedAt, now)}`;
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
  const { FormAPI } = useAPIv2();
  const title = useEditorStore((s) => s.title);
  const mode = useEditorStore((s) => s.mode);
  const isSaving = useEditorStore((s) => s.isSaving);
  const isDirty = useEditorStore((s) => s.isDirty);
  const sidebarOpen = useEditorStore((s) => s.sidebarOpen);
  const toggleMode = useEditorStore((s) => s.toggleMode);
  const toggleSidebar = useEditorStore((s) => s.toggleSidebar);
  const saveForm = useEditorStore((s) => s.saveForm);
  const redo = useEditorStore((s) => s.redo);
  const historyLen = useEditorStore((s) => s.history.length);
  const futureLen = useEditorStore((s) => s.future.length);
  const [settingsPopupActive, setSettingsPopupActive] = useState(false);

  // isDirty covers typing that has not been snapshotted yet (undo snapshots first).
  const canUndo = historyLen > 1 || isDirty;
  const canRedo = futureLen > 0;

  const handleUndo = () => {
    const store = useEditorStore.getState();
    store.saveSnapshot();
    store.undo();
  };

  return (
    <div className={style.header_container}>
      <div className={style.header}>
        <button
          type="button"
          className={`${style.header_button} ${style.tool}`}
          onClick={() => navigate(`/admin/forms`)}
          aria-label="양식 목록으로"
          title="양식 목록으로"
        >
          <Svg type={"arrowLeft"} width="20px" height="20px" />
        </button>
        <div className={style.title}>
          <span>{title || "제목 없음"}</span>
        </div>

        <SaveStatus />

        <div className={style.header_actions}>
          <HeaderButton
            label="실행 취소"
            shortcut={`${MOD}Z`}
            icon="undo"
            onClick={handleUndo}
            disabled={!canUndo}
          />
          <HeaderButton
            label="다시 실행"
            shortcut={isMac ? "⌘⇧Z" : "Ctrl+Shift+Z"}
            icon="redo"
            onClick={redo}
            disabled={!canRedo}
          />
          <HeaderButton
            label={mode === "preview" ? "편집으로 돌아가기" : "미리보기"}
            icon={mode === "preview" ? "edit" : "preview"}
            onClick={toggleMode}
            active={mode === "preview"}
          />
          <HeaderButton
            label={isSaving ? "저장 중" : "저장"}
            shortcut={`${MOD}S`}
            icon="save"
            onClick={() => saveForm(FormAPI)}
            disabled={isSaving}
            className={`${style.save} ${isDirty ? style.save_dirty : ""}`}
          />
          <HeaderButton
            label="양식 설정"
            icon="settings"
            onClick={() => setSettingsPopupActive(true)}
          />
          {mode === "edit" && (
            <HeaderButton
              label={sidebarOpen ? "사이드바 닫기" : "사이드바 열기"}
              shortcut={`${MOD}\\`}
              icon="menu"
              onClick={toggleSidebar}
              active={sidebarOpen}
            />
          )}
        </div>
      </div>
      {settingsPopupActive && (
        <FormSettingsPopup setState={setSettingsPopupActive} />
      )}
    </div>
  );
};

export default Header;
