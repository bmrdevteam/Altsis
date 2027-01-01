import i18n from "i18n";
import { Dispatch, KeyboardEvent, SetStateAction, useEffect, useRef, useState } from "react";
import useEscapeLayer from "components/popup/useEscapeLayer";
import useAPIv2 from "hooks/useAPIv2";
import { TChatMessage, TChatRoomNotice } from "types/chat";

type TEditSave = (
  messageId: string,
  content: string
) => Promise<{ message: TChatMessage; notice?: TChatRoomNotice | null }>;

type Options = {
  boardId?: string;
  roomId: string;
  /** 지금 입력칸 글 */
  input: string;
  setInput: (value: string) => void;
  setMessages: Dispatch<SetStateAction<TChatMessage[]>>;
  /** 고친 메시지가 공지였으면 바뀐 공지 */
  onNoticeChange?: (notice: TChatRoomNotice | null) => void;
  focusInput: () => void;
  /** 저장 API를 바꿀 때 (DM·그룹 채팅, 스레드). 없으면 보드 채팅 방 메시지 API */
  save?: TEditSave;
  /** 지금 보이는 메시지. 고치던 메시지가 지워지면 고치기를 끝낸다(#2585). */
  messages?: TChatMessage[];
};

/** 내 글 메시지를 입력칸에서 고치기. 고치는 동안 쓰던 글은 따로 두었다가 끝나면 되돌린다. DM·스레드에서도 save를 넘겨 쓴다. */
export function useBoardChatEdit({
  boardId,
  roomId,
  input,
  setInput,
  setMessages,
  onNoticeChange,
  focusInput,
  save,
  messages,
}: Options) {
  const { BoardChatAPI } = useAPIv2();
  const [editing, setEditing] = useState<TChatMessage | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const draftRef = useRef("");

  // 방을 옮기면 고치기를 끝낸다 (입력칸은 방을 열 때 비운다)
  useEffect(() => {
    setEditing(null);
    draftRef.current = "";
  }, [roomId]);

  useEffect(() => {
    if (!editing || !messages) return;
    const now = messages.find((m) => m._id === editing._id);
    if (!now || now.isDeleted) finish();
  }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (message: TChatMessage) => {
    if (!editing) draftRef.current = input;
    setEditing(message);
    setInput(message.content);
    focusInput();
  };

  const finish = () => {
    setEditing(null);
    setInput(draftRef.current);
    draftRef.current = "";
  };

  // 입력칸 밖에 초점이 있어도 Esc는 고치기부터 그만둔다(메시지 창이 먼저 닫히면 고치던 글이 사라진다)
  useEscapeLayer(finish, editing !== null);

  /** @returns 끝났으면 true (실패하면 고치는 상태 그대로) */
  const submit = async () => {
    if (!editing || isSaving) return false;
    const text = input.trim();
    if (!text) return false;
    if (text === editing.content) {
      finish();
      return true;
    }
    setIsSaving(true);
    try {
      const { message, notice } = save
        ? await save(editing._id, text)
        : await BoardChatAPI.UBoardChatMessage({
            params: { boardId: boardId || "", roomId, messageId: editing._id },
            data: { content: text },
          });
      setMessages((prev) =>
        prev.map((m) =>
          m._id === message._id
            ? { ...m, content: message.content, isEdited: true, editedAt: message.editedAt }
            : m
        )
      );
      if (notice && notice.message === message._id) onNoticeChange?.(notice);
      finish();
      return true;
    } catch {
      window.alert(i18n.t("boards:chat.editFailed"));
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  /** 고치는 동안만 입력칸 키 처리: Esc 취소, Enter 저장. 입력칸에 onKeyDown을 넘기면 기본 Enter 처리가 빠지므로 평소엔 undefined. */
  const keyDownWhileEditing = (save: () => void) =>
    editing
      ? (e: KeyboardEvent<HTMLTextAreaElement>) => {
          if (e.key === "Escape") {
            e.preventDefault();
            finish();
          } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            save();
          }
        }
      : undefined;

  return { editing, isSaving, start, cancel: finish, submit, keyDownWhileEditing };
}
