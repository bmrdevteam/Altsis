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
}: {
  content: string;
  tone?: "own" | "other";
  /** 보낸 뒤 고친 메시지면 끝에 "(수정됨)" */
  edited?: boolean;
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
      return part;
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
}: Props) => {
  // Text message - detect and render URLs
  if (message.messageType === "text") {
    return <TextContent content={message.content} tone={tone} edited={message.isEdited} />;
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
