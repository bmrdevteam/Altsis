import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Svg from "assets/svg/Svg";
import { PRESET_REACTION_EMOJIS } from "./chatMessageExtras";
import ChatMessageSheet from "./ChatMessageSheet";
import style from "./chatUi.module.scss";

type Props = {
  isOwn: boolean;
  onReply: () => void;
  onPresetEmoji: (emoji: string) => void;
  onOpenPicker: (anchor: DOMRect) => void;
  onDelete?: () => void;
  /** 내 글 메시지 고치기 (보드 채팅) */
  onEdit?: () => void;
  /** 이 메시지를 방 공지로 올리기 (보드 채팅 관리자) */
  onPinNotice?: () => void;
  /** 이 메시지 아래 스레드 열기 (보드 채팅) */
  onThread?: () => void;
  /**
   * menu(기본): ⋯ 버튼 하나. toolbar: 마우스를 올리면 말풍선 위에 뜨는 작은 막대(리액션·답장·스레드·⋯).
   * toolbar는 마우스 없는 기기에서는 숨고, sheetOpen일 때 아래 메뉴(ChatMessageSheet)를 띄운다.
   */
  variant?: "menu" | "toolbar";
  /** 길게 누른 메시지: 마우스 없는 기기에서 아래 메뉴를 연다 (toolbar일 때만) */
  sheetOpen?: boolean;
  onSheetClose?: () => void;
  /** 글 복사 (아래 메뉴) */
  onCopy?: () => void;
};

/** 마우스 없는 기기(휴대폰·태블릿 손가락) */
const isTouchOnly = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(hover: none)").matches;

const MENU_WIDTH = 180;
const MENU_ITEM_HEIGHT = 40;
const MENU_PADDING = 28;
const PRESET_WIDTH = 320;
const PRESET_HEIGHT = 44;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const menuPos = (anchor: DOMRect, itemCount: number) => {
  const menuHeight = MENU_PADDING + MENU_ITEM_HEIGHT * itemCount;
  let left = anchor.right + 4;
  if (left + MENU_WIDTH > window.innerWidth - 8) {
    left = anchor.left - MENU_WIDTH - 4;
  }
  let top = anchor.bottom + 4;
  if (top + menuHeight > window.innerHeight - 8) {
    top = anchor.top - menuHeight - 4;
  }
  return {
    top: clamp(top, 8, window.innerHeight - menuHeight - 8),
    left: clamp(left, 8, window.innerWidth - MENU_WIDTH - 8),
  };
};

const presetPos = (anchor: DOMRect) => {
  const left = clamp(
    anchor.left + anchor.width / 2 - PRESET_WIDTH / 2,
    8,
    window.innerWidth - PRESET_WIDTH - 8
  );
  const top = clamp(anchor.top - PRESET_HEIGHT - 8, 8, window.innerHeight - PRESET_HEIGHT - 8);
  return { top, left };
};

const ChatMessageActions = ({
  isOwn,
  onReply,
  onPresetEmoji,
  onOpenPicker,
  onDelete,
  onEdit,
  onPinNotice,
  onThread,
  variant = "menu",
  sheetOpen,
  onSheetClose,
  onCopy,
}: Props) => {
  const [menuAnchor, setMenuAnchor] = useState<DOMRect | null>(null);
  const [presetAnchor, setPresetAnchor] = useState<DOMRect | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const presetRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuAnchor && !presetAnchor) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuAnchor(null);
        setPresetAnchor(null);
        setConfirmDelete(false);
      }
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target) ||
        presetRef.current?.contains(target)
      ) {
        return;
      }
      setMenuAnchor(null);
      setPresetAnchor(null);
      setConfirmDelete(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [menuAnchor, presetAnchor]);

  const closeAll = () => {
    setMenuAnchor(null);
    setPresetAnchor(null);
    setConfirmDelete(false);
  };

  const itemCount = confirmDelete
    ? 3
    : 2 + (onThread ? 1 : 0) + (onEdit ? 1 : 0) + (onPinNotice ? 1 : 0) + (isOwn && onDelete ? 1 : 0);
  const menu = menuAnchor ? menuPos(menuAnchor, itemCount) : null;
  const toolbar = variant === "toolbar";
  const preset = presetAnchor ? presetPos(presetAnchor) : null;

  return (
    <div
      ref={triggerRef}
      className={`${style.messageActions} ${toolbar ? style.messageToolbar : ""} ${
        menuAnchor || presetAnchor ? style.messageActionsOpen : ""
      }`}
    >
      {toolbar ? (
        <>
          <button
            type="button"
            className={style.toolbarBtn}
            title={i18n.t("common:msgr.reaction")}
            aria-label={i18n.t("common:msgr.reaction")}
            onClick={(e) => {
              e.stopPropagation();
              setMenuAnchor(null);
              setPresetAnchor(presetAnchor ? null : e.currentTarget.getBoundingClientRect());
            }}
          >
            <Svg type="addReaction" width="16px" height="16px" />
          </button>
          <button type="button" className={style.toolbarBtn} title={i18n.t("common:msgr.reply")} aria-label={i18n.t("common:msgr.reply")} onClick={onReply}>
            <Svg type="reply" width="16px" height="16px" />
          </button>
          {onThread ? (
            <button type="button" className={style.toolbarBtn} title={i18n.t("common:msgr.thread")} aria-label={i18n.t("common:msgr.thread")} onClick={onThread}>
              <Svg type="forum" width="16px" height="16px" />
            </button>
          ) : null}
        </>
      ) : null}
      <button
        type="button"
        className={toolbar ? style.toolbarBtn : `${style.actionBtn} ${style.actionBtnReact}`}
        title={i18n.t("common:msgr.messageMenu")}
        aria-label={i18n.t("common:msgr.messageMenu")}
        aria-expanded={!!menuAnchor}
        onClick={(e) => {
          e.stopPropagation();
          setPresetAnchor(null);
          setConfirmDelete(false);
          if (menuAnchor) {
            setMenuAnchor(null);
            return;
          }
          setMenuAnchor(e.currentTarget.getBoundingClientRect());
        }}
      >
        {toolbar ? <Svg type="horizontalDots" width="16px" height="16px" /> : <span aria-hidden>⋯</span>}
      </button>
      {toolbar && sheetOpen && onSheetClose && isTouchOnly() ? (
        <ChatMessageSheet
          onClose={onSheetClose}
          onReply={onReply}
          onPresetEmoji={onPresetEmoji}
          onOpenPicker={onOpenPicker}
          onThread={onThread}
          onEdit={onEdit}
          onPinNotice={onPinNotice}
          onCopy={onCopy}
          onDelete={isOwn ? onDelete : undefined}
        />
      ) : null}
      {menu
        ? createPortal(
            <div
              ref={menuRef}
              className={style.actionMenu}
              role="menu"
              aria-label={i18n.t("common:msgr.messageMenu")}
              style={{ top: menu.top, left: menu.left }}
            >
              {confirmDelete ? (
                <>
                  <p className={style.actionMenuWarn}>
                    {i18n.t("common:msgr.deleteConfirm")}
                  </p>
                  <button
                    type="button"
                    className={style.actionMenuItem}
                    role="menuitem"
                    onClick={() => setConfirmDelete(false)}
                  >
                    <Svg type="x" width="16px" height="16px" /> {i18n.t("common:msgr.cancel")}
                  </button>
                  <button
                    type="button"
                    className={`${style.actionMenuItem} ${style.actionMenuItemDanger}`}
                    role="menuitem"
                    onClick={() => {
                      closeAll();
                      onDelete?.();
                    }}
                  >
                    <Svg type="trash" width="16px" height="16px" /> {i18n.t("common:msgr.delete")}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className={style.actionMenuItem}
                    role="menuitem"
                    onClick={() => {
                      closeAll();
                      onReply();
                    }}
                  >
                    <Svg type="reply" width="16px" height="16px" /> {i18n.t("common:msgr.reply")}
                  </button>
                  {onThread ? (
                    <button
                      type="button"
                      className={style.actionMenuItem}
                      role="menuitem"
                      onClick={() => {
                        closeAll();
                        onThread();
                      }}
                    >
                      <Svg type="forum" width="16px" height="16px" /> {i18n.t("common:msgr.thread")}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={style.actionMenuItem}
                    role="menuitem"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPresetAnchor(e.currentTarget.getBoundingClientRect());
                    }}
                  >
                    <Svg type="addReaction" width="16px" height="16px" /> {i18n.t("common:msgr.reaction")}
                  </button>
                  {onEdit ? (
                    <button
                      type="button"
                      className={style.actionMenuItem}
                      role="menuitem"
                      onClick={() => {
                        closeAll();
                        onEdit();
                      }}
                    >
                      <Svg type="edit" width="16px" height="16px" /> {i18n.t("common:msgr.edit")}
                    </button>
                  ) : null}
                  {onPinNotice ? (
                    <button
                      type="button"
                      className={style.actionMenuItem}
                      role="menuitem"
                      onClick={() => {
                        closeAll();
                        onPinNotice();
                      }}
                    >
                      <Svg type="pin" width="16px" height="16px" /> {i18n.t("common:msgr.pin")}
                    </button>
                  ) : null}
                  {isOwn && onDelete ? (
                    <button
                      type="button"
                      className={`${style.actionMenuItem} ${style.actionMenuItemDanger}`}
                      role="menuitem"
                      onClick={() => setConfirmDelete(true)}
                    >
                      <Svg type="trash" width="16px" height="16px" /> {i18n.t("common:msgr.delete")}
                    </button>
                  ) : null}
                </>
              )}
            </div>,
            document.body
          )
        : null}
      {preset
        ? createPortal(
            <div
              ref={presetRef}
              className={style.presetRow}
              role="listbox"
              aria-label={i18n.t("common:msgr.reactionPick")}
              style={{ top: preset.top, left: preset.left }}
            >
              {PRESET_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={style.presetEmoji}
                  aria-label={emoji}
                  onClick={() => {
                    onPresetEmoji(emoji);
                    closeAll();
                  }}
                >
                  {emoji}
                </button>
              ))}
              <button
                type="button"
                className={style.presetEmoji}
                title={i18n.t("common:msgr.otherEmoji")}
                aria-label={i18n.t("common:msgr.otherEmoji")}
                onClick={(e) => {
                  onOpenPicker(e.currentTarget.getBoundingClientRect());
                  closeAll();
                }}
              >
                <Svg type="plus" width="14px" height="14px" />
              </button>
            </div>,
            document.body
          )
        : null}
    </div>
  );
};

export default ChatMessageActions;
