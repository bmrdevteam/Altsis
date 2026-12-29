/** 「채팅으로 보내기」: 내가 있는 대화와 보드 채팅방을 골라 이름과 주소를 보낸다. 한 방에는 한 번만 보낸다. */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import base from "components/template/template.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { chatRoomName } from "layout/navbar/chatUi/chatRoomName";
import { TChatRoom } from "types/chat";
import style from "./page.module.scss";

const ChatSend = ({ content }: { content: string }) => {
  const { t } = useTranslation("common");
  const { currentUser, currentSchool, currentSeason } = useAuth();
  const { ChatAPI, BoardChatAPI } = useAPIv2();
  /** null이면 불러오는 중 */
  const [rooms, setRooms] = useState<TChatRoom[] | null>(null);
  const [text, setText] = useState("");
  const [sent, setSent] = useState<Record<string, "busy" | "done">>({});

  useEffect(() => {
    let live = true;
    Promise.all([ChatAPI.RChatRooms(), ChatAPI.RChatBoardRooms({ query: { season: currentSeason?._id, school: currentSchool?._id } })])
      .then(([talks, boards]) => live && setRooms([...(talks.rooms || []), ...(boards.rooms || [])]))
      .catch((err) => {
        if (!live) return;
        setRooms([]);
        ALERT_ERROR(err);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 펼칠 때 한 번 읽는다
  }, []);

  const mark = (id: string, state?: "busy" | "done") => setSent(({ [id]: _before, ...rest }) => (state ? { ...rest, [id]: state } : rest));
  const send = async (room: TChatRoom) => {
    if (sent[room._id]) return;
    mark(room._id, "busy");
    try {
      if (room.type === "board" && room.board) await BoardChatAPI.CBoardChatMessage({ params: { boardId: room.board, roomId: room._id }, data: { content } });
      else await ChatAPI.CChatMessage({ params: { roomId: room._id }, data: { content } });
      mark(room._id, "done");
    } catch (err) {
      mark(room._id);
      ALERT_ERROR(err);
    }
  };

  if (!rooms) return <p className={base.empty}>{t("template.loading")}</p>;
  if (!rooms.length) return <p className={base.empty}>{t("template.page.noRooms")}</p>;
  const word = text.trim().toLowerCase();
  const named = rooms.map((room) => ({ room, name: chatRoomName(room, currentUser?.userId ?? "") }));
  return (
    <>
      <input
        type="search"
        className={base.search}
        value={text}
        placeholder={t("template.search")}
        aria-label={t("template.search")}
        onChange={(event) => setText(event.target.value)}
      />
      <ul className={style.picks} aria-label={t("template.page.toChat")}>
        {named
          .filter(({ name }) => name.toLowerCase().includes(word))
          .map(({ room, name }) => (
            <li key={room._id}>
              <span className={style.pickName}>{name}</span>
              <button type="button" className={base.outlineBtn} disabled={Boolean(sent[room._id])} onClick={() => send(room)}>
                {t(sent[room._id] === "done" ? "template.page.sent" : "template.page.send")}
              </button>
            </li>
          ))}
      </ul>
    </>
  );
};

export default ChatSend;
