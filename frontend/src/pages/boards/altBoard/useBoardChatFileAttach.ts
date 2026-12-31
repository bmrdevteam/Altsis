import { IMAGE_MESSAGE_CONTENT } from "./boardChatFormat";
import { ChangeEvent, ClipboardEvent, Dispatch, DragEvent, SetStateAction, useEffect, useRef, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TChatMessage } from "types/chat";

type Options = {
  /** 바뀌면 담아 둔 파일을 비운다 */
  roomId: string;
  /** 담을 수 있는 파일인지(너무 크면 안내하고 false). 없으면 다 받는다 */
  accept?: (file: File) => boolean;
} & (
  | { boardId: string; setMessages: Dispatch<SetStateAction<TChatMessage[]>>; send?: undefined }
  /** 보드 밖(1:1·그룹)에서 올려 보내는 일. 실패를 알린 뒤 던지면 파일을 그대로 둔다 */
  | { send: (file: File) => Promise<void>; boardId?: undefined; setMessages?: undefined }
);

/** 채팅 파일 첨부: 붙여넣기·끌어 놓기·파일 고르기로 한 개를 담아 두었다가 올려 보낸다. */
export function useBoardChatFileAttach({ boardId, roomId, setMessages, send, accept }: Options) {
  const { BoardChatAPI } = useAPIv2();
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 방을 옮기면 담아 둔 파일을 비운다
  useEffect(() => setPendingFile(null), [roomId]);

  const pick = (file: File) => {
    if (!accept || accept(file)) setPendingFile(file);
  };

  const sendToBoard = async (file: File) => {
    if (!boardId) return;
    const formData = new FormData();
    formData.append("file", file);
    const { attachment } = await BoardChatAPI.CBoardChatFileUpload({
      params: { boardId, roomId },
      data: formData,
    });
    const isImage = file.type.startsWith("image/");
    const { message } = await BoardChatAPI.CBoardChatMessage({
      params: { boardId, roomId },
      data: {
        content: isImage ? IMAGE_MESSAGE_CONTENT : file.name,
        messageType: isImage ? "image" : "file",
        attachment,
      },
    });
    setMessages((prev) => [...prev, message]);
  };

  const upload = async () => {
    if (!pendingFile || isUploading) return;
    setIsUploading(true);
    try {
      await (send ?? sendToBoard)(pendingFile);
      setPendingFile((now) => (now === pendingFile ? null : now)); // 올리는 사이 다른 방에서 고른 파일은 둔다
    } catch {
      // error handled by useAPIv2
    }
    setIsUploading(false);
  };

  // 클립보드 그림 붙여넣기
  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          pick(file);
          break;
        }
      }
    }
  };

  const dropProps = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setIsDragging(true);
    },
    onDragLeave: () => setIsDragging(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) pick(file);
    },
  };

  const onFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) pick(file);
    e.target.value = "";
  };

  return {
    pendingFile,
    pick,
    clear: () => setPendingFile(null),
    isDragging,
    isUploading,
    fileInputRef,
    upload,
    onPaste,
    dropProps,
    onFileSelect,
  };
}
