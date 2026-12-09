import { useCallback, useEffect, useState } from "react";

/** 다른 화면(예: 404 안내)에서 검색 창을 열 때 보내는 이벤트 */
export const OPEN_COMMAND_PALETTE_EVENT = "altsis:open-command-palette";

export const openCommandPalette = () => {
  window.dispatchEvent(new Event(OPEN_COMMAND_PALETTE_EVENT));
};

const useCommandPalette = () => {
  const [isOpen, setIsOpen] = useState(false);

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    const handleOpenRequest = () => setIsOpen(true);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, handleOpenRequest);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, handleOpenRequest);
    };
  }, []);

  return { isOpen, open, close };
};

export default useCommandPalette;
