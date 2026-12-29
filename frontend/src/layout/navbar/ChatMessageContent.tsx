import i18n from "i18n";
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
  /** text의 at 자리(@ 다음)에서 시작하는 멘션 이름을 돌려주면 "@이름"을 칩으로 칠한다 (보드 채팅) */
  mentionAt?: TMentionAt;
};

export type TMentionAt = (text: string, at: number) => string | undefined;

/** 글 조각에서 mentionAt이 찾은 "@이름"을 칩으로 바꾼다 */
const renderMentions = (text: string, mentionAt: TMentionAt | undefined, keyPrefix: string) => {
  if (!mentionAt || !text.includes("@")) return [text];
  const out: (string | JSX.Element)[] = [];
  let buf = "";
  let i = 0;
  while (i < text.length) {
    const name = text[i] === "@" ? mentionAt(text, i + 1) : undefined;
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
  mentionAt,
}: {
  content: string;
  tone?: "own" | "other";
  /** 보낸 뒤 고친 메시지면 끝에 "(수정됨)" */
  edited?: boolean;
  mentionAt?: TMentionAt;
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
      return renderMentions(part, mentionAt, String(i));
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
      {edited ? <span className={style.edited_mark}>{i18n.t("common:util.edited")}</span> : null}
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
  mentionAt,
}: Props) => {
  // Text message - detect and render URLs
  if (message.messageType === "text") {
    return (
      <TextContent
        content={message.content}
        tone={tone}
        edited={showEditedMark && message.isEdited}
        mentionAt={mentionAt}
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
