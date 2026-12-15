import { useEffect, useRef, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TChatMessage } from "types/chat";
import { formatDate, formatTime } from "./boardChatFormat";
import style from "./boardChatWorkspace.module.scss";

type Props = {
  boardId: string;
  roomId: string;
  /** 대화에서 그 메시지로 옮겨 간다. 찾지 못하면 false */
  onJump: (message: TChatMessage) => Promise<boolean>;
  onClose: () => void;
};

/** 방 안 메시지 찾기 (머리글 아래에 열린다) */
const BoardChatSearchPanel = ({ boardId, roomId, onJump, onClose }: Props) => {
  const { BoardChatAPI } = useAPIv2();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<TChatMessage[] | null>(null);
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
      setResults([...messages].reverse());
    } catch {
      if (seq === searchSeqRef.current) setResults([]);
    }
    if (seq === searchSeqRef.current) setIsSearching(false);
  };

  const handlePick = async (message: TChatMessage) => {
    setNotice("");
    const found = await onJump(message);
    if (!found) setNotice("이 메시지는 너무 오래되어 대화에서 바로 열 수 없어요.");
  };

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
            if (e.key === "Escape") onClose();
          }}
          placeholder="이 방에서 메시지 찾기"
          aria-label="이 방에서 메시지 찾기"
        />
        <button type="submit" disabled={!query.trim() || isSearching}>
          찾기
        </button>
        <button type="button" onClick={onClose} aria-label="찾기 닫기">
          닫기
        </button>
      </form>
      {isSearching && <div className={style.search_status}>찾는 중...</div>}
      {!isSearching && results && results.length === 0 && (
        <div className={style.search_status}>맞는 메시지가 없어요.</div>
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
