import i18n from "i18n";
import { useState } from "react";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TChatRoom } from "types/chat";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import style from "./chat.module.scss";
import { profileSrc } from "utils/avatarFallback";

type Props = {
  room: TChatRoom;
  onClose: () => void;
  onUpdated: (room: TChatRoom) => void;
};

const RoomSettings = ({ room, onClose, onUpdated }: Props) => {
  const { ChatAPI } = useAPIv2();

  const [roomName, setRoomName] = useState(room.name || "");
  const [allowInvites, setAllowInvites] = useState(
    room.settings?.allowInvites !== false
  );
  const [allowChat, setAllowChat] = useState(
    room.settings?.allowChat !== false
  );
  const [isSaving, setIsSaving] = useState(false);
  const [removingUserId, setRemovingUserId] = useState<string | null>(null);

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const { room: updatedRoom } = await ChatAPI.UChatRoom({
        params: { roomId: room._id },
        data: {
          name: roomName || undefined,
          settings: {
            allowInvites,
            allowChat,
          },
        },
      });
      onUpdated(updatedRoom);
    } catch (err) {
      ALERT_ERROR(err);
      setIsSaving(false);
    }
  };

  const handleRemoveParticipant = async (participantId: string, userName: string) => {
    if (!window.confirm(i18n.t("common:msgr.kickConfirm", { name: userName }))) return;

    setRemovingUserId(participantId);
    try {
      const { room: updatedRoom } = await ChatAPI.DChatRoomParticipant({
        params: { roomId: room._id, participantId },
      });
      onUpdated(updatedRoom);
    } catch (err) {
      ALERT_ERROR(err);
    }
    setRemovingUserId(null);
  };

  return (
    <Popup
      setState={onClose}
      title={i18n.t("common:msgr.roomSettings")}
      closeBtn
      style={{ maxWidth: "400px", width: "100%" }}
    >
      <div className={style.room_settings}>
        {/* Room Name */}
        <div className={style.setting_item}>
          <div className={style.setting_label}>{i18n.t("common:msgr.roomName")}</div>
          <input
            type="text"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            placeholder={i18n.t("common:msgr.roomNamePlaceholder")}
            className={style.setting_input}
          />
        </div>

        {/* Participants */}
        <div className={style.setting_item}>
          <div className={style.setting_left}>
            <div className={style.setting_label}>
              {i18n.t("common:msgr.participants", { n: room.participants.length })}
            </div>
            <div className={style.participants_manage_list}>
              {room.participants.map((participant) => {
                const isCreator = participant.user === room.creator;
                const isRemoving = removingUserId === participant.user;

                return (
                  <div key={participant.user} className={style.participant_manage_item}>
                    <img
                      src={profileSrc(participant.profile, participant.userName, participant.user)}
                      alt={participant.userName}
                      className={style.participant_avatar}
                    />
                    <span className={style.participant_name}>
                      {participant.userName}
                    </span>
                    {isCreator ? (
                      <span className={style.creator_badge}>{i18n.t("common:msgr.owner")}</span>
                    ) : (
                      <button
                        className={style.remove_participant_btn}
                        onClick={() => handleRemoveParticipant(participant.user, participant.userName)}
                        disabled={isRemoving}
                      >
                        {isRemoving ? "..." : i18n.t("common:msgr.kick")}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Allow Invites Toggle */}
        <div className={style.setting_item}>
          <div className={style.setting_left}>
            <div className={style.setting_label}>{i18n.t("common:msgr.allowInvite")}</div>
            <div className={style.setting_description}>
              {i18n.t("common:msgr.allowInviteHint")}
            </div>
          </div>
          <label className={style.toggle}>
            <input
              type="checkbox"
              checked={allowInvites}
              onChange={(e) => setAllowInvites(e.target.checked)}
            />
            <span className={style.toggle_slider}></span>
          </label>
        </div>

        {/* Allow Chat Toggle */}
        <div className={style.setting_item}>
          <div className={style.setting_left}>
            <div className={style.setting_label}>{i18n.t("common:msgr.allowSend")}</div>
            <div className={style.setting_description}>
              {i18n.t("common:msgr.allowSendHint")}
            </div>
          </div>
          <label className={style.toggle}>
            <input
              type="checkbox"
              checked={allowChat}
              onChange={(e) => setAllowChat(e.target.checked)}
            />
            <span className={style.toggle_slider}></span>
          </label>
        </div>

        {/* Save Button */}
        <div className={style.action_buttons}>
          <Button type="solid" disabled={isSaving} onClick={handleSave}>
            {isSaving ? i18n.t("common:msgr.saving") : i18n.t("common:msgr.save")}
          </Button>
        </div>
      </div>
    </Popup>
  );
};

export default RoomSettings;
