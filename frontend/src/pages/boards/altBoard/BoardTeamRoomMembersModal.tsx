import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TBoard } from "types/board";
import { TChatParticipant, TChatRoom } from "types/chat";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import containerStyle from "./boardChatContainer.module.scss";
import MemberInvitePicker from "./MemberInvitePicker";
import ChatPortal from "layout/navbar/chatUi/ChatPortal";

type BoardMember = {
  user: string;
  userId: string;
  userName: string;
  profile?: string;
};

type Props = {
  board: TBoard;
  roomId: string;
  room?: TChatRoom | null;
  boardMembers: BoardMember[];
  canManageMembers?: boolean;
  onClose: () => void;
  onRoomUpdated?: (room: TChatRoom) => void;
  onLeftRoom?: () => void;
};

/** 팀방 멤버 보기·추가·제거·나가기 */
const BoardTeamRoomMembersModal = ({
  board,
  roomId,
  room,
  boardMembers,
  canManageMembers,
  onClose,
  onRoomUpdated,
  onLeftRoom,
}: Props) => {
  const { t } = useTranslation("boards");
  const { currentUser } = useAuth();
  const { BoardChatAPI } = useAPIv2();
  const [addMemberIds, setAddMemberIds] = useState<string[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);

  const participants: TChatParticipant[] = room?.participants || [];
  const participantIds = new Set(participants.map((p) => p.user));
  const addableMembers = boardMembers.filter(
    (m) => m.user !== currentUser?._id && !participantIds.has(m.user)
  );
  const canAdd = !!canManageMembers && addableMembers.length > 0;

  const handleAddMembers = async () => {
    if (!addMemberIds.length || isUpdating) return;
    setIsUpdating(true);
    try {
      const { room: updated } = await BoardChatAPI.CBoardChatRoomParticipants({
        params: { boardId: board._id, roomId },
        data: { memberIds: addMemberIds },
      });
      onRoomUpdated?.(updated);
      setAddMemberIds([]);
    } catch {
      // handled by useAPIv2
    }
    setIsUpdating(false);
  };

  const handleRemoveParticipant = async (userId: string) => {
    const isSelf = userId === currentUser?._id;
    const ok = window.confirm(
      isSelf ? t("chat.room.leaveConfirm") : t("chat.room.removeConfirm")
    );
    if (!ok) return;
    setIsUpdating(true);
    try {
      const { room: updated } = await BoardChatAPI.DBoardChatRoomParticipant({
        params: { boardId: board._id, roomId, userId },
      });
      if (isSelf) {
        onClose();
        onLeftRoom?.();
      } else {
        onRoomUpdated?.(updated);
      }
    } catch {
      // handled by useAPIv2
    }
    setIsUpdating(false);
  };

  return (
    <ChatPortal>
      <div
        className={containerStyle.modal_backdrop}
        onClick={() => !isUpdating && onClose()}
      >
        <div
          className={containerStyle.modal}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-labelledby="team-room-members-title"
        >
          <h3 id="team-room-members-title" className={containerStyle.modal_title}>
            {t("chat.room.members")}
          </h3>
          <div className={containerStyle.member_checklist}>
            {participants.map((p) => {
              const isSelf = p.user === currentUser?._id;
              const canRemove =
                isSelf || canManageMembers || room?.creator === currentUser?._id;
              return (
                <div key={p.user} className={containerStyle.member_row}>
                  <span>{p.userName}</span>
                  {canRemove && (
                    <button
                      type="button"
                      className={containerStyle.member_row_action}
                      disabled={isUpdating}
                      onClick={() => handleRemoveParticipant(p.user)}
                    >
                      {isSelf ? t("chat.room.leave") : t("chat.room.remove")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {canAdd && (
            <div className={containerStyle.modal_label}>
              {t("chat.room.addMembers")}
              <MemberInvitePicker
                members={addableMembers}
                selectedIds={addMemberIds}
                onChange={setAddMemberIds}
              />
            </div>
          )}

          <div className={containerStyle.modal_actions}>
            <button
              type="button"
              className={containerStyle.modal_btn_secondary}
              disabled={isUpdating}
              onClick={onClose}
            >
              {t("chat.close")}
            </button>
            {canAdd && (
              <button
                type="button"
                className={containerStyle.modal_btn_primary}
                disabled={!addMemberIds.length || isUpdating}
                onClick={handleAddMembers}
              >
                {t("chat.room.add")}
              </button>
            )}
          </div>
        </div>
      </div>
    </ChatPortal>
  );
};

export default BoardTeamRoomMembersModal;
