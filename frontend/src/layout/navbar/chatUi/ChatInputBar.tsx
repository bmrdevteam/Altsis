import i18n from "i18n";
import {
  ReactNode,
  useEffect,
  useRef,
  useState,
  KeyboardEvent,
  ChangeEvent,
  ClipboardEvent,
} from "react";
import Svg from "assets/svg/Svg";
import VoiceField from "components/voice/VoiceField";
import { isComposingKey } from "utils/imeEnter";
import { canAutoFocusInput, isTyping } from "utils/touchInput";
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
  /** 있으면 상자가 두 줄이 된다: 위는 쓰는 글, 아래는 leftSlot · 이 단추들 · 보내기 */
  toolSlot?: ReactNode;
  showTextarea?: boolean;
  centerHint?: ReactNode;
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onKeyUp?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: ClipboardEvent<HTMLTextAreaElement>) => void;
  /** true면 바깥 padding/border 없이 필 바만 렌더 (Chat 드래그 컨테이너용) */
  bare?: boolean;
  /** 값이 바뀌면 textarea에 포커스하고 인용 다음으로 커서를 둔다 */
  focusNonce?: number;
  /**
   * 마운트될 때 메시지 입력칸에 포커스한다(손가락으로 쓰는 기기에서는 키보드가 가려서 하지 않는다).
   * "idle"은 다른 칸에 글을 쓰고 있지 않을 때만: 대화를 불러오는 사이 옮겨 간 곳의 커서를 빼앗지 않는다.
   */
  autoFocus?: boolean | "idle";
  /**
   * 빈 칸에 흐리게 보일 추천 글. →나 Tab으로 넣고, 넣은 글은 직접 쓴 글처럼 고치거나 보낸다.
   * 손가락으로 쓰는 기기에는 넣을 키가 없어 보이지 않는다.
   */
  suggestion?: string;
  /** 이 이름으로 온 「입력칸에 채워 줘」 부탁(requestCompose)을 받아 글을 채우고 커서를 끝에 둔다 */
  composeChannel?: string;
  /** 말로 쓰기를 둔다. 대화가 바뀌면 달라지는 글자를 준다: 말하던 것이 다른 대화로 이어지지 않게 한다. */
  voice?: string;
};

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
  toolSlot,
  showTextarea = true,
  centerHint,
  onKeyDown,
  onKeyUp,
  onPaste,
  bare,
  focusNonce,
  autoFocus,
  suggestion,
  composeChannel,
  voice,
}: Props) => {
  /** 말하는 중. 입력칸의 단추 자리를 말로 쓰기의 줄이 쓴다 */
  const [speaking, setSpeaking] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const tip = suggestion && canAutoFocusInput() ? suggestion : "";
  const ghost = tip || placeholder;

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
    if (!autoFocus || !canAutoFocusInput()) return;
    if (autoFocus === "idle" && isTyping()) return;
    inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 뜰 때만
  }, []);

  useEffect(() => {
    adjustHeight();
  }, [value, showTextarea, ghost]);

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

  /** 글을 채우고 커서를 끝에 둔다. */
  const fill = (next: string) => {
    latest.current.onChange(next);
    // 값이 그려진 다음 틀에 커서를 끝으로 옮긴다.
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(next.length, next.length);
      adjustHeight();
    });
  };

  useEffect(() => {
    if (!composeChannel) return undefined;
    return onComposeRequest(composeChannel, (text) => fill(mergeComposeText(latest.current.value, text)));
  }, [composeChannel]);

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    onChange(e.target.value);
    adjustHeight();
  };

  /** 추천 글을 넣는 키인가. 글이 있거나 한글을 조합하는 중이거나 다른 키와 함께 누르면 평소 하던 일을 한다. */
  const takesTip = (e: KeyboardEvent<HTMLTextAreaElement>) =>
    !!tip &&
    !e.currentTarget.value &&
    (e.key === "ArrowRight" || e.key === "Tab") &&
    !(e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) &&
    !isComposingKey(e.nativeEvent);

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (takesTip(e)) {
      e.preventDefault();
      fill(tip);
      return;
    }
    if (onKeyDown) {
      onKeyDown(e);
      return;
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!sendDisabled && !disabled) onSend();
    }
  };

  const field = showTextarea ? (
    <textarea
      ref={inputRef}
      className={style.textarea}
      value={value}
      disabled={disabled}
      readOnly={speaking}
      placeholder={ghost}
      aria-label={inputLabel}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onKeyUp={onKeyUp}
      onPaste={onPaste}
      rows={1}
    />
  ) : (
    <span className={style.inputHint}>{centerHint}</span>
  );

  const mic = voice !== undefined && (
    <VoiceField
      key={voice}
      value={value}
      onChange={onChange}
      disabled={disabled}
      onBusy={setSpeaking}
      onDone={(text) => (canAutoFocusInput() ? fill(text) : onChange(text))}
    />
  );
  const send = (
    <button
      type="button"
      className={`${style.sendButton} ${sendActive && !sendDisabled ? style.active : ""}`}
      disabled={sendDisabled || disabled}
      onClick={onSend}
      aria-label={sendTitle}
      title={sendTitle}
    >
      <Svg type="send" width="20px" height="20px" />
    </button>
  );
  const bar = (
    <div className={`${style.inputBar} ${toolSlot || speaking ? style.withTools : ""}`}>
      {/* 보이는 순서대로 키보드가 옮겨 다니게, 두 줄이면 글이 먼저다 */}
      {toolSlot || speaking ? null : leftSlot}
      {field}
      {toolSlot && !speaking ? leftSlot : null}
      {toolSlot && !speaking ? <div className={style.tools}>{toolSlot}</div> : null}
      {mic}
      {speaking ? null : send}
    </div>
  );

  if (bare) return bar;
  return <div className={style.inputContainer}>{bar}</div>;
};

export default ChatInputBar;
