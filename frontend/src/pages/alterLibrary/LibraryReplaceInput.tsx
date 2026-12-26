import { useRef } from "react";
import { LIBRARY_FILE_ACCEPT } from "./libraryFiles";

/** 메뉴에서 파일을 고르게 하는 숨은 파일 칸. 메뉴는 누르면 사라지므로 화면 쪽에 하나 둔다. */
export const useReplaceInput = () => {
  const inputRef = useRef<HTMLInputElement>(null);
  const onPickRef = useRef<((file: File) => void) | null>(null);
  return {
    inputRef,
    onPickRef,
    pick: (onPick: (file: File) => void) => {
      onPickRef.current = onPick;
      inputRef.current?.click();
    },
  };
};

const LibraryReplaceInput = ({ control }: { control: ReturnType<typeof useReplaceInput> }) => (
  <input
    ref={control.inputRef}
    type="file"
    accept={LIBRARY_FILE_ACCEPT}
    style={{ display: "none" }}
    onChange={(e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) control.onPickRef.current?.(file);
    }}
  />
);

export default LibraryReplaceInput;
