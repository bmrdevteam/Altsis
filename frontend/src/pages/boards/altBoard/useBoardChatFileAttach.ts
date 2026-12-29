import { IMAGE_MESSAGE_CONTENT } from "./boardChatFormat";
import { ChangeEvent, ClipboardEvent, Dispatch, DragEvent, SetStateAction, useEffect, useRef, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TChatMessage } from "types/chat";

type Options = {
  boardId: string;
  roomId: string;
  setMessages: Dispatch<SetStateAction<TChatMessage[]>>;
};

/** 보드 채팅 파일 첨부: 붙여넣기·끌어 놓기·파일 고르기로 한 개를 담아 두었다가 올려 보낸다. */
export function useBoardChatFileAttach({ boardId, roomId, setMessages }: Options) {
  const { BoardChatAPI } = useAPIv2();
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 방을 옮기면 담아 둔 파일을 비운다
  useEffect(() => setPendingFile(null), [roomId]);

  const upload = async () => {
    if (!pendingFile || isUploading) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", pendingFile);
      const { attachment } = await BoardChatAPI.CBoardChatFileUpload({
        params: { boardId, roomId },
        data: formData,
      });
      const isImage = pendingFile.type.startsWith("image/");
      const { message } = await BoardChatAPI.CBoardChatMessage({
        params: { boardId, roomId },
        data: {
          content: isImage ? IMAGE_MESSAGE_CONTENT : pendingFile.name,
          messageType: isImage ? "image" : "file",
          attachment,
        },
      });
      setMessages((prev) => [...prev, message]);
      setPendingFile(null);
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
          setPendingFile(file);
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
      if (file) setPendingFile(file);
    },
  };

  const onFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setPendingFile(file);
    e.target.value = "";
  };

  return {
    pendingFile,
    pick: setPendingFile,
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
