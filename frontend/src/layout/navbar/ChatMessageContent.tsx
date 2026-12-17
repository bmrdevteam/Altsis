import { TChatMessage } from "types/chat";
import Svg from "assets/svg/Svg";
import { splitQuoteContent } from "./chatUi/chatMessageExtras";
import style from "./chat.module.scss";

type Props = {
  message: TChatMessage;
  onImageClick?: (url: string) => void;
  onFileDownload?: (message: TChatMessage) => void;
  /** When rendered inside a chat bubble, drop nested surface styles. */
  inBubble?: boolean;
  /** Own-message tone for contrast on colored bubbles. */
  tone?: "own" | "other";
  /** false면 본문 끝 "(수정됨)"을 빼고, 쓰는 쪽이 시간 옆에 따로 보여 준다 (보드 채팅) */
  showEditedMark?: boolean;
  /** 본문의 "@이름"을 칩으로 칠할 이름들 (보드 채팅 멤버) */
  mentionNames?: string[];
};

const MENTION_END = /^[\s.,!?)\]}:;~]|^님/;

/** text의 at 자리에서 시작하는 멤버 이름 (뒤가 끝·공백·문장부호·호칭일 때만) */
const mentionAt = (text: string, at: number, names: string[]) =>
  names.find((n) => {
    if (!text.startsWith(n, at)) return false;
    const rest = text.slice(at + n.length);
    return !rest || MENTION_END.test(rest);
  });

/** 글 조각에서 "@이름"(끝·공백·문장부호·호칭이 뒤따를 때)을 칩으로 바꾼다. 긴 이름부터 맞춘다. */
const renderMentions = (text: string, names: string[], keyPrefix: string) => {
  if (!names.length || !text.includes("@")) return [text];
  const sorted = [...names].sort((a, b) => b.length - a.length);
  const out: (string | JSX.Element)[] = [];
  let buf = "";
  let i = 0;
  while (i < text.length) {
    const name = text[i] === "@" ? mentionAt(text, i + 1, sorted) : undefined;
    if (name) {
      if (buf) out.push(buf);
      buf = "";
      out.push(
        <span key={`${keyPrefix}-${i}`} className={style.mention_chip}>
          @{name}
        </span>
      );
      i += name.length + 1;
    } else {
      buf += text[i];
      i += 1;
    }
  }
  if (buf) out.push(buf);
  return out;
};

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
};

const TextContent = ({
  content,
  tone = "other",
  edited = false,
  mentionNames = [],
}: {
  content: string;
  tone?: "own" | "other";
  /** 보낸 뒤 고친 메시지면 끝에 "(수정됨)" */
  edited?: boolean;
  mentionNames?: string[];
}) => {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const { quote, body } = splitQuoteContent(content);

  const renderWithLinks = (text: string) => {
    const parts = text.split(urlRegex);
    return parts.map((part, i) => {
      if (part.match(urlRegex)) {
        return (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className={style.message_link}
          >
            {part}
          </a>
        );
      }
      return renderMentions(part, mentionNames, String(i));
    });
  };

  return (
    <span>
      {quote ? (
        <span
          className={`${style.quote_block} ${
            tone === "own" ? style.quote_block_own : ""
          }`}
        >
          {renderWithLinks(quote)}
        </span>
      ) : null}
      {body ? <span>{renderWithLinks(body)}</span> : null}
      {edited ? <span className={style.edited_mark}>(수정됨)</span> : null}
    </span>
  );
};

const ChatMessageContent = ({
  message,
  onImageClick,
  onFileDownload,
  inBubble = false,
  tone = "other",
  showEditedMark = true,
  mentionNames,
}: Props) => {
  // Text message - detect and render URLs
  if (message.messageType === "text") {
    return (
      <TextContent
        content={message.content}
        tone={tone}
        edited={showEditedMark && message.isEdited}
        mentionNames={mentionNames}
      />
    );
  }

  // Image message
  if (message.messageType === "image" && message.attachment) {
    return (
      <div
        className={`${style.image_message} ${
          inBubble ? style.image_message_in_bubble : ""
        }`}
      >
        <img
          src={message.attachment.url}
          alt={message.attachment.fileName}
          onClick={() => onImageClick?.(message.attachment!.url)}
        />
      </div>
    );
  }

  // File message
  if (message.messageType === "file" && message.attachment) {
    return (
      <div
        className={[
          style.file_message,
          inBubble ? style.file_message_in_bubble : "",
          inBubble && tone === "own" ? style.file_message_own : "",
        ]
          .filter(Boolean)
          .join(" ")}
        onClick={() => onFileDownload?.(message)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onFileDownload?.(message);
          }
        }}
      >
        <div className={style.file_icon}>
          <Svg type="file" width="24px" height="24px" />
        </div>
        <div className={style.file_info}>
          <span className={style.file_name}>{message.attachment.fileName}</span>
          <span className={style.file_size}>
            {formatFileSize(message.attachment.fileSize)}
          </span>
        </div>
        <div className={style.download_icon}>
          <Svg type="download" width="20px" height="20px" />
        </div>
      </div>
    );
  }

  // System message
  if (message.messageType === "system") {
    return <span className={style.system_message}>{message.content}</span>;
  }

  // Default fallback
  return <span>{message.content}</span>;
};

export default ChatMessageContent;
