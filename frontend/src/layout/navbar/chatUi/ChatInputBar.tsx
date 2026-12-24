import i18n from "i18n";
import {
  ReactNode,
  useEffect,
  useRef,
  KeyboardEvent,
  ChangeEvent,
  ClipboardEvent,
} from "react";
import Svg from "assets/svg/Svg";
import { canAutoFocusInput } from "utils/touchInput";
import { mergeComposeText, onComposeRequest } from "./composeRequest";
import style from "./chatUi.module.scss";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  placeholder?: string;
  /** 안내 글이 없을 때 읽기 프로그램이 읽을 입력 칸 이름 */
  inputLabel?: string;
  /** 입력 칸까지 막는다(쓸 수 없는 방). 보내는 동안은 sendDisabled만 쓴다: 입력 칸을 막으면 커서가 빠졌다(#2588 #2705). */
  disabled?: boolean;
  sendDisabled?: boolean;
  sendActive?: boolean;
  sendTitle?: string;
  leftSlot?: ReactNode;
  showTextarea?: boolean;
  centerHint?: ReactNode;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onKeyUp?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
  /** true면 바깥 padding/border 없이 필 바만 렌더 (Chat 드래그 컨테이너용) */
  bare?: boolean;
  /** 값이 바뀌면 textarea에 포커스하고 인용 다음으로 커서를 둔다 */
  focusNonce?: number;
  /** 마운트될 때 메시지 입력칸에 포커스한다(손가락으로 쓰는 기기에서는 키보드가 가려서 하지 않는다) */
  autoFocus?: boolean;
  onRefine?: () => void;
  refineDisabled?: boolean;
  refineActive?: boolean;
  refineTitle?: string;
  /** 이 이름으로 온 「입력칸에 채워 줘」 부탁(requestCompose)을 받아 글을 채우고 커서를 끝에 둔다 */
  composeChannel?: string;
};

const RefineSparkle = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
    <path
      fill="currentColor"
      d="M11.5 9.5 9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5z"
    />
    <path
      fill="currentColor"
      d="M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9z"
    />
    <path
      fill="currentColor"
      d="M19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z"
    />
  </svg>
);

const TEXTAREA_MAX_HEIGHT_PX = 240;

const ChatInputBar = ({
  value,
  onChange,
  onSend,
  placeholder,
  inputLabel,
  disabled,
  sendDisabled,
  sendActive,
  sendTitle = i18n.t("common:msgr.send"),
  leftSlot,
  showTextarea = true,
  centerHint,
  onKeyDown,
  onKeyUp,
  onPaste,
  bare,
  focusNonce,
  autoFocus,
  onRefine,
  refineDisabled,
  refineActive,
  refineTitle = i18n.t("common:msgr.refine"),
  composeChannel,
}: Props) => {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };

  // 비어 있으면 안내 글(placeholder)이 들어갈 높이로 잡는다. scrollHeight는 안내 글을 세지 않아,
  // 좁은 패널에서 안내 글 둘째 줄이 잘렸다. 패널 너비가 바뀌면 줄 수도 바뀌므로 너비도 지켜본다.
  const adjustHeight = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    let height = el.scrollHeight;
    if (!el.value && el.placeholder) {
      el.value = el.placeholder;
      height = el.scrollHeight;
      el.value = "";
    }
    el.style.height = `${Math.min(height, TEXTAREA_MAX_HEIGHT_PX)}px`;
  };

  useEffect(() => {
    adjustHeight();
  }, [value, showTextarea, placeholder]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let width = el.offsetWidth;
    const observer = new ResizeObserver(() => {
      if (el.offsetWidth === width) return;
      width = el.offsetWidth;
      adjustHeight();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [showTextarea]);

  useEffect(() => {
    if (!focusNonce) return;
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(value.length, value.length); // 쓰던 글 끝에서 이어 쓴다(#2585: 인용 바로 뒤, 쓰던 글 앞에 놓였다)
    adjustHeight();
  }, [focusNonce]);

  useEffect(() => {
    if (!composeChannel) return undefined;
    return onComposeRequest(composeChannel, (text) => {
      const next = mergeComposeText(latest.current.value, text);
      latest.current.onChange(next);
      // 값이 그려진 다음 틀에 커서를 끝으로 옮긴다.
      window.requestAnimationFrame(() => {
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(next.length, next.length);
        adjustHeight();
      });
    });
  }, [composeChannel]);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    adjustHeight();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (onKeyDown) {
      onKeyDown(e);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!sendDisabled && !disabled) onSend();
    }
  };

  const bar = (
    <div className={style.inputBar}>
      {leftSlot}
      {showTextarea ? (
        <textarea
          ref={inputRef}
          className={style.textarea}
          value={value}
          disabled={disabled}
          autoFocus={autoFocus && canAutoFocusInput()}
          placeholder={placeholder}
          aria-label={inputLabel}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onKeyUp={onKeyUp}
          onPaste={onPaste}
          rows={1}
        />
      ) : (
        <span className={style.inputHint}>{centerHint}</span>
      )}
      {onRefine ? (
        <button
          type="button"
          className={`${style.sendButton} ${style.refineButton} ${
            refineActive && !refineDisabled ? style.refineActive : ""
          }`}
          disabled={refineDisabled || disabled}
          onClick={onRefine}
          aria-label={refineTitle}
          title={refineTitle}
        >
          <RefineSparkle />
        </button>
      ) : null}
      <button
        type="button"
        className={`${style.sendButton} ${
          sendActive && !sendDisabled ? style.active : ""
        }`}
        disabled={sendDisabled || disabled}
        onClick={onSend}
        aria-label={sendTitle}
        title={sendTitle}
      >
        <Svg type="send" width="20px" height="20px" />
      </button>
    </div>
  );

  if (bare) return bar;
  return <div className={style.inputContainer}>{bar}</div>;
};

export default ChatInputBar;
