import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import useAPIv2 from "hooks/useAPIv2";
import { TChatMessage } from "types/chat";
import { formatDate, formatTime } from "./boardChatFormat";
import style from "./boardChatWorkspace.module.scss";

type Props = {
  boardId: string;
  roomId: string;
  /** 대화에 불러 둔 메시지. 찾은 뒤 고치거나 지운 글을 결과에도 비춘다 */
  messages: TChatMessage[];
  /** 대화에서 그 메시지로 옮겨 간다. 찾지 못하면 false */
  onJump: (message: TChatMessage) => Promise<boolean>;
  onClose: () => void;
};

/** 방 안 메시지 찾기 (머리글 아래에 열린다) */
const BoardChatSearchPanel = ({ boardId, roomId, messages: loaded, onJump, onClose }: Props) => {
  const { t } = useTranslation("boards");
  const { BoardChatAPI } = useAPIv2();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<TChatMessage[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [notice, setNotice] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const runSearch = async () => {
    const q = query.trim();
    if (!q) return;
    const seq = ++searchSeqRef.current;
    setIsSearching(true);
    setNotice("");
    try {
      const { messages } = await BoardChatAPI.RBoardChatMessages({
        params: { boardId, roomId },
        query: { q, limit: 30 },
      });
      if (seq !== searchSeqRef.current) return;
      setFound([...messages].reverse());
    } catch {
      if (seq === searchSeqRef.current) setFound([]);
    }
    if (seq === searchSeqRef.current) setIsSearching(false);
  };

  const handlePick = async (message: TChatMessage) => {
    setNotice("");
    const jumped = await onJump(message);
    if (!jumped) setNotice(t("chat.search.tooOld"));
  };

  const results = useMemo(() => {
    const now = new Map(loaded.map((m) => [m._id, m]));
    return found?.map((m) => now.get(m._id) ?? m).filter((m) => !m.isDeleted) ?? null;
  }, [found, loaded]);

  return (
    <div className={style.search_panel}>
      <form
        className={style.search_row}
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch();
        }}
      >
        <input
          ref={inputRef}
          type="search"
          value={query}
          maxLength={50}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.preventDefault(); // 이 칸이 받았다: 메시지 창까지 닫히지 않는다
            onClose();
          }}
          placeholder={t("chat.search.placeholder")}
          aria-label={t("chat.search.placeholder")}
        />
        <button type="submit" disabled={!query.trim() || isSearching}>
          {t("chat.search.button")}
        </button>
        <button type="button" onClick={onClose} aria-label={t("chat.search.closeAria")}>
          {t("chat.close")}
        </button>
      </form>
      {isSearching && <div className={style.search_status}>{t("chat.search.searching")}</div>}
      {!isSearching && results && results.length === 0 && (
        <div className={style.search_status}>{t("chat.search.none")}</div>
      )}
      {notice && <div className={style.search_status}>{notice}</div>}
      {!isSearching && results && results.length > 0 && (
        <ul className={style.search_results}>
          {results.map((m) => (
            <li key={m._id}>
              <button type="button" onClick={() => void handlePick(m)}>
                <span className={style.search_meta}>
                  {m.senderName} · {formatDate(m.createdAt)} {formatTime(m.createdAt)}
                </span>
                <span className={style.search_text}>{m.content}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default BoardChatSearchPanel;
