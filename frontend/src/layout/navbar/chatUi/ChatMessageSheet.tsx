import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Svg from "assets/svg/Svg";
import style from "./chatMessageSheet.module.scss";

/** 길게 누른 손가락을 떼며 생기는 클릭이 바로 메뉴를 닫지 않게 하는 시간 (ms) */
const OPEN_GUARD_MS = 400;

/** 아래 메뉴 맨 위 줄의 빠른 리액션 (나머지는 "다른 리액션"으로 고른다) */
export const SHEET_REACTION_EMOJIS = ["👍", "❤️", "😄", "🎉", "✅"];

export type TChatSheetActions = {
  onReply: () => void;
  onPresetEmoji: (emoji: string) => void;
  onOpenPicker: (anchor: DOMRect) => void;
  onThread?: () => void;
  onEdit?: () => void;
  onPinNotice?: () => void;
  onCopy?: () => void;
  onDelete?: () => void;
};

type Props = TChatSheetActions & { onClose: () => void };

/**
 * 휴대폰(마우스 없는 기기) 메시지 메뉴: 말풍선을 길게 누르면 화면 아래에서 올라온다.
 * 맨 위 줄은 리액션, 그 아래는 답장·스레드·복사·수정·공지·삭제. 삭제는 한 번 더 묻는다.
 */
const ChatMessageSheet = ({
  onClose,
  onReply,
  onPresetEmoji,
  onOpenPicker,
  onThread,
  onEdit,
  onPinNotice,
  onCopy,
  onDelete,
}: Props) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const openedAt = useRef(Date.now());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const run = (action?: () => void) => () => {
    onClose();
    action?.();
  };

  const items: {
    key: string;
    label: string;
    action?: () => void;
    hint?: string;
    icon: string;
  }[] = [
    { key: "reply", label: i18n.t("common:msgr.reply"), action: onReply, icon: "reply" },
    { key: "thread", label: i18n.t("common:msgr.thread"), action: onThread, icon: "forum" },
    { key: "copy", label: i18n.t("common:msgr.copy"), action: onCopy, icon: "copy" },
    { key: "edit", label: i18n.t("common:msgr.edit"), action: onEdit, icon: "edit" },
    {
      key: "pin",
      icon: "pin",
      label: i18n.t("common:msgr.pin"),
      action: onPinNotice,
      hint: i18n.t("common:msgr.adminOnly"),
    },
  ];

  return createPortal(
    <div
      className={style.backdrop}
      role="presentation"
      onClick={() => {
        if (Date.now() - openedAt.current >= OPEN_GUARD_MS) onClose();
      }}
    >
      <div
        className={style.sheet}
        role="menu"
        aria-label={i18n.t("common:msgr.messageMenu")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={style.grabber} aria-hidden />
        {confirmDelete ? (
          <div className={style.confirm}>
            <p className={style.confirmText}>{i18n.t("common:msgr.deleteConfirm")}</p>
            <button
              type="button"
              className={style.item}
              role="menuitem"
              onClick={() => setConfirmDelete(false)}
            >
              {i18n.t("common:msgr.cancel")}
            </button>
            <button
              type="button"
              className={`${style.item} ${style.danger}`}
              role="menuitem"
              onClick={run(onDelete)}
            >
              {i18n.t("common:msgr.delete")}
            </button>
          </div>
        ) : (
          <>
            <div className={style.emojiRow}>
              {SHEET_REACTION_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className={style.emoji}
                  aria-label={i18n.t("common:msgr.reactWith", { emoji })}
                  onClick={run(() => onPresetEmoji(emoji))}
                >
                  {emoji}
                </button>
              ))}
              <button
                type="button"
                className={style.emoji}
                aria-label={i18n.t("common:msgr.otherReaction")}
                onClick={(e) => {
                  const anchor = e.currentTarget.getBoundingClientRect();
                  onClose();
                  onOpenPicker(anchor);
                }}
              >
                <Svg type="plus" width="18px" height="18px" />
              </button>
            </div>
            <div className={style.list}>
              {items
                .filter((item) => item.action)
                .map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={style.item}
                    role="menuitem"
                    onClick={run(item.action)}
                  >
                    <Svg type={item.icon} width="20px" height="20px" />
                    {item.label}
                    {item.hint ? (
                      <span className={style.hint}>{item.hint}</span>
                    ) : null}
                  </button>
                ))}
              {onDelete ? (
                <button
                  type="button"
                  className={`${style.item} ${style.danger}`}
                  role="menuitem"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Svg type="trash" width="20px" height="20px" />
                  {i18n.t("common:msgr.delete")}
                </button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
};

export default ChatMessageSheet;
