import i18n from "i18n";
import { useState, useEffect } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TChatRoom, TChatUser } from "types/chat";
import Popup from "components/popup/Popup";
import { PanelButton } from "components/panel/Panel";
import { profileSrc } from "utils/avatarFallback";
import style from "./chat.module.scss";

type Props = {
  onClose: () => void;
  onChatCreated: (room: TChatRoom) => void;
};

const NewChat = ({ onClose, onChatCreated }: Props) => {
  const { currentSchool, currentRegistration } = useAuth();
  const { ChatAPI } = useAPIv2();

  const [searchQuery, setSearchQuery] = useState("");
  /** 찾은 사람과, 무엇으로 찾은 것인지. 지금 조건의 답이 오기 전에는 「없습니다」를 보이지 않는다. */
  const [found, setFound] = useState<{ key: string; users: TChatUser[] }>();
  const [selectedUser, setSelectedUser] = useState<TChatUser | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const sid = currentSchool?.school || undefined;
  const seasonId = currentRegistration?.season || undefined;
  const searchKey = [sid, seasonId, searchQuery].join("|");
  const users = found?.users ?? [];
  const isSearching = found?.key !== searchKey;

  useEffect(() => {
    let stale = false; // 늦게 온 앞 글자의 답이 지금 답을 덮지 않게
    const debounce = setTimeout(async () => {
      let next: TChatUser[] = [];
      try {
        const query = { q: searchQuery || undefined, sid, seasonId, direct: true };
        next = (await ChatAPI.RChatUsers({ query })).users;
      } catch (err) {
        if (!stale) ALERT_ERROR(err);
      }
      if (!stale) setFound({ key: searchKey, users: next });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(debounce);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey]);

  const handleSelectUser = (user: TChatUser) => {
    setSelectedUser((prev) => (prev?._id === user._id ? null : user));
  };

  const handleCreateChat = async () => {
    if (!selectedUser) return;

    setIsCreating(true);
    try {
      const { room } = await ChatAPI.CChatRoom({
        data: {
          type: "direct",
          participants: [
            {
              user: selectedUser._id,
              userId: selectedUser.userId,
              userName: selectedUser.userName,
              profile: selectedUser.profile,
            },
          ],
        },
      });
      onChatCreated(room);
    } catch (err) {
      ALERT_ERROR(err);
      setIsCreating(false);
    }
  };

  return (
    <Popup
      setState={onClose}
      title={i18n.t("common:msgr.newMessage")}
      closeBtn
      style={{ maxWidth: "400px", width: "100%" }}
      headActions={
        <PanelButton kind="primary" disabled={!selectedUser || isCreating} onClick={handleCreateChat}>
          {isCreating ? i18n.t("common:msgr.creating") : i18n.t("common:msgr.startChat")}
        </PanelButton>
      }
    >
      <div className={style.new_chat}>
        {/* Search Input */}
        <div className={style.search_container}>
          <input
            type="text"
            placeholder={i18n.t("common:msgr.searchUser")}
            aria-label={i18n.t("common:msgr.searchUser")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
          />
        </div>

        {/* Users List */}
        <div className={style.users_list}>
          {users.length === 0 ? (
            <div className={isSearching ? style.loading : style.empty}>
              {isSearching
                ? i18n.t("common:msgr.searching")
                : searchQuery
                ? i18n.t("common:msgr.noResults")
                : i18n.t("common:msgr.noUsers")}
            </div>
          ) : (
            users.map((user) => (
              <button
                key={user._id}
                type="button"
                aria-pressed={selectedUser?._id === user._id}
                className={`${style.user_item} ${
                  selectedUser?._id === user._id ? style.selected : ""
                }`}
                onClick={() => handleSelectUser(user)}
              >
                <img
                  src={profileSrc(user.profile, user.userName, user._id)}
                  alt=""
                  className={style.user_avatar}
                />
                <div className={style.user_info}>
                  <div className={style.user_name}>{user.userName}</div>
                  <div className={style.user_id}>{user.userId}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </Popup>
  );
};

export default NewChat;
