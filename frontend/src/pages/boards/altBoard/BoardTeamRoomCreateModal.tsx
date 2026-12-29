import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TBoard, TMemberUser } from "types/board";
import { TChatRoom } from "types/chat";
import useAPIv2 from "hooks/useAPIv2";
import MemberInvitePicker from "./MemberInvitePicker";
import style from "./boardChatContainer.module.scss";
import ChatPortal from "layout/navbar/chatUi/ChatPortal";

type Props = {
  board: TBoard;
  /** 초대할 수 있는 멤버(나 빼고) */
  candidates: TMemberUser[];
  onClose: () => void;
  onCreated: (room: TChatRoom) => void;
};

/** 보드 채팅의 비공개 팀방 만들기 창 */
const BoardTeamRoomCreateModal = ({ board, candidates, onClose, onCreated }: Props) => {
  const { t } = useTranslation("boards");
  const { BoardChatAPI } = useAPIv2();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [isCreating, setIsCreating] = useState(false);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed || isCreating) return;
    setIsCreating(true);
    try {
      const { room } = await BoardChatAPI.CBoardChatRoom({
        params: { boardId: board._id },
        data: {
          name: trimmed,
          description: description.trim() || undefined,
          memberIds,
        },
      });
      onCreated(room);
    } catch {
      // error handled by useAPIv2
    }
    setIsCreating(false);
  };

  return (
    <ChatPortal>
      <div className={style.modal_backdrop} onClick={() => !isCreating && onClose()}>
        <div
          className={style.modal}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-labelledby="create-team-room-title"
        >
          <h3 id="create-team-room-title" className={style.modal_title}>
            {t("chat.createRoom")}
          </h3>
          <p className={style.modal_hint}>{t("chat.room.hint")}</p>
          <label className={style.modal_label}>
            {t("chat.room.name")}
            <input
              className={style.modal_input}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && handleCreate()} // Enter로 만들기(#2588)
              placeholder={t("chat.room.nameExample")}
              autoFocus
              maxLength={40}
            />
          </label>
          <label className={style.modal_label}>
            {t("chat.room.desc")}
            <input
              className={style.modal_input}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t("chat.room.descPlaceholder")}
              maxLength={120}
            />
          </label>
          <div className={style.modal_label}>
            {t("chat.room.invite")}
            <MemberInvitePicker
              members={candidates}
              selectedIds={memberIds}
              onChange={setMemberIds}
              emptyText={t("chat.room.noCandidates")}
            />
          </div>
          <div className={style.modal_actions}>
            <button
              type="button"
              className={style.modal_btn_secondary}
              disabled={isCreating}
              onClick={onClose}
            >
              {t("chat.cancel")}
            </button>
            <button
              type="button"
              className={style.modal_btn_primary}
              disabled={!name.trim() || isCreating}
              onClick={handleCreate}
            >
              {isCreating ? t("chat.room.creating") : t("chat.room.create")}
            </button>
          </div>
        </div>
      </div>
    </ChatPortal>
  );
};

export default BoardTeamRoomCreateModal;
