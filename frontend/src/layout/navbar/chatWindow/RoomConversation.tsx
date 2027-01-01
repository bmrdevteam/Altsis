import i18n from "i18n";
import { KeyboardEvent, useRef, useState } from "react";
import { TChatMessage, TChatRoom } from "types/chat";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import Svg from "assets/svg/Svg";
import DriveAttach from "components/drive/attach/DriveAttach";
import BoardChatEditBanner from "pages/boards/altBoard/BoardChatEditBanner";
import BoardChatFilePreview from "pages/boards/altBoard/BoardChatFilePreview";
import BoardChatMessageRow, { TBoardChatRowActions } from "pages/boards/altBoard/BoardChatMessageRow";
import { useBoardChatFileAttach } from "pages/boards/altBoard/useBoardChatFileAttach";
import { useBoardChatScroll } from "pages/boards/altBoard/useBoardChatScroll";
import style from "pages/boards/altBoard/boardChat.module.scss";
import ws from "pages/boards/altBoard/boardChatWorkspace.module.scss";
import { ChatEmojiPicker, ChatInputBar, chatUiStyle } from "../chatUi";
import { useBubbleLongPress } from "../chatUi/useBubbleLongPress";
import ImageLightbox from "../ImageLightbox";
import { openChatAttachment } from "utils/chatAttachmentLink";

type Props = {
  room: TChatRoom;
  /** 방이 바뀐 것을 아는 이름. 아직 방이 없는 1:1도 상대마다 다르다 */
  roomKey: string;
  messages: TChatMessage[];
  isLoading: boolean;
  firstUnreadId: string | null;
  hasMore: boolean;
  onLoadMore: () => Promise<void>;
  typingName?: string;
  input: string;
  onInput: (value: string) => void;
  onSend: () => void;
  /** 고치는 중의 키. 없으면 Enter로 보낸다 */
  onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
  onTyping: () => void;
  busy: boolean;
  /** 메시지를 고치는 중이면 그만두는 동작 */
  onCancelEdit?: () => void;
  attach: ReturnType<typeof useBoardChatFileAttach>;
  focusNonce: number;
  autoFocus: boolean | "idle";
  onReply: (msg: TChatMessage) => void;
  onEdit: (msg: TChatMessage) => void;
  onDelete: (messageId: string) => void;
  onToggleReaction: (msg: TChatMessage, emoji: string) => void;
};

/**
 * 메시지 창의 1:1·그룹 대화. 말풍선·입력 칸·스크롤을 보드 채팅과 같은 부품과 모양으로 그린다
 * (따로 만들면 한쪽만 예전 모양으로 남는다).
 */
const RoomConversation = ({
  room,
  roomKey,
  messages,
  isLoading,
  firstUnreadId,
  hasMore,
  onLoadMore,
  typingName,
  input,
  onInput,
  onSend,
  onKeyDown,
  onTyping,
  busy,
  onCancelEdit,
  attach,
  focusNonce,
  autoFocus,
  onReply,
  onEdit,
  onDelete,
  onToggleReaction,
}: Props) => {
  const { currentUser } = useAuth();
  const compact = useTheme().designStyle === "modern";
  const areaRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const loadingMoreRef = useRef(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ messageId: string; anchor: DOMRect } | null>(null);
  const press = useBubbleLongPress(setActiveId, { tapToggles: false });
  const { newBelow, handleScroll: trackScroll, jumpToLatest } = useBoardChatScroll({
    areaRef,
    endRef,
    messages,
    myObjectId: currentUser?._id,
    firstUnreadId,
    resetKey: roomKey,
  });

  // 맨 위에 닿으면 이전 메시지를 더 부르고, 보던 자리를 지킨다
  const handleScroll = async () => {
    if (!trackScroll() || !hasMore || loadingMoreRef.current) return;
    const area = areaRef.current;
    const before = area?.scrollHeight ?? 0;
    loadingMoreRef.current = true;
    await onLoadMore();
    requestAnimationFrame(() => {
      if (area) area.scrollTop = area.scrollHeight - before;
      loadingMoreRef.current = false;
    });
  };

  const rowActions: TBoardChatRowActions = {
    onReply: (msg) => {
      setActiveId(null);
      onReply(msg);
    },
    onToggleReaction,
    onOpenPicker: (messageId, anchor) => setPicker({ messageId, anchor }),
    onDelete: (messageId) => {
      setActiveId(null);
      onDelete(messageId);
    },
    onEdit,
    onImageClick: setLightboxUrl,
    onFileDownload: (msg) => openChatAttachment(msg.attachment?.url),
  };

  const ready = !!(input.trim() || attach.pendingFile);

  return (
    <div
      className={style.container}
      {...attach.dropProps}
      style={{ position: "relative", minHeight: 0, border: "none", borderRadius: 0 }}
    >
      {attach.isDragging && (
        <div className={style.drag_overlay}>
          <span>{i18n.t("common:msgr.dropHere")}</span>
        </div>
      )}

      <div className={ws.messages_wrap}>
        <div className={style.messages_area} ref={areaRef} onScroll={handleScroll} onClick={() => setActiveId(null)}>
          {isLoading ? (
            <div className={style.loading}>{i18n.t("common:msgr.loading")}</div>
          ) : messages.length === 0 ? (
            <div className={style.empty_state}>{i18n.t("common:msgr.first")}</div>
          ) : (
            messages.map((msg, index) => (
              <BoardChatMessageRow
                key={msg._id}
                msg={msg}
                prevMsg={messages[index - 1]}
                nextMsg={messages[index + 1]}
                currentUserId={currentUser?._id}
                currentUserName={currentUser?.userName}
                compact={compact}
                readParticipants={room.participants}
                isFirstUnread={msg._id === firstUnreadId}
                active={activeId === msg._id}
                setActive={setActiveId}
                press={press}
                actions={rowActions}
              />
            ))
          )}
          <div ref={endRef} />
        </div>
        {newBelow > 0 && (
          <button type="button" className={ws.new_below_btn} onClick={jumpToLatest}>
            {i18n.t(newBelow === 1 ? "boards:chat.newBelowOne" : "boards:chat.newBelowMany", { n: newBelow })}
          </button>
        )}
      </div>

      {typingName && (
        <div className={style.typing_indicator}>{i18n.t("common:msgr.typing", { name: typingName })}</div>
      )}

      {attach.pendingFile && (
        <BoardChatFilePreview
          file={attach.pendingFile}
          busy={attach.isUploading}
          onCancel={attach.clear}
          onSend={onSend}
        />
      )}

      <div className={`${style.input_area} ${ws.composer_wrap}`}>
        <div className={ws.above_input}>{onCancelEdit && <BoardChatEditBanner onCancel={onCancelEdit} />}</div>
        <input
          ref={attach.fileInputRef}
          type="file"
          accept="image/*,.pdf,.hwp,.hwpx,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.zip,.txt,.csv,.json,.md"
          style={{ display: "none" }}
          onChange={attach.onFileSelect}
        />
        <ChatInputBar
          bare
          autoFocus={autoFocus}
          value={input}
          onChange={onInput}
          onSend={onSend}
          onKeyDown={onKeyDown}
          onKeyUp={onTyping}
          onPaste={attach.onPaste}
          placeholder={i18n.t(onCancelEdit ? "common:msgr.editPlaceholder" : "common:msgr.placeholder")}
          sendDisabled={busy || !ready}
          sendActive={ready}
          sendTitle={i18n.t(onCancelEdit ? "common:msgr.edit" : "common:msgr.send")}
          focusNonce={focusNonce}
          voice={roomKey}
          leftSlot={
            <>
              <button
                type="button"
                className={chatUiStyle.slotBtn}
                onClick={() => attach.fileInputRef.current?.click()}
                title={i18n.t("common:msgr.attach")}
              >
                <Svg type="paperclip" width="20px" height="20px" />
              </button>
              <DriveAttach iconOnly className={chatUiStyle.slotBtn} max={1} onFiles={([file]) => attach.pick(file)} />
            </>
          }
        />
        <div className={style.enter_hint} aria-hidden>
          {i18n.t("boards:chat.enterHint")}
        </div>
      </div>

      {lightboxUrl && <ImageLightbox imageUrl={lightboxUrl} onClose={() => setLightboxUrl(null)} />}

      {picker && (
        <ChatEmojiPicker
          anchor={picker.anchor}
          onClose={() => setPicker(null)}
          onSelect={(emoji) => {
            const msg = messages.find((m) => m._id === picker.messageId);
            if (msg) onToggleReaction(msg, emoji);
          }}
        />
      )}
    </div>
  );
};

export default RoomConversation;
