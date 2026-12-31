/**
 * 「새로 만들기」로 만든 파일은 「새 발표 (2)」 같은 이름으로 시작한다. 그 이름 그대로 저장하면 내용의 제목으로 바꾼다.
 * 한 번 이름이 생기면 그 뒤로는 내용이 바뀌어도 따라 바꾸지 않는다.
 */
import { useRef } from "react";
import { fileNameOf } from "components/editorModes/fileName";
import i18n from "i18n";
import { TDriveItem } from "types/drive";
import { NEW_FILES, TFileMode } from "../driveKinds";
import { nameParts } from "../driveView";
import { titleOfContent } from "./contentTitle";
import type { TContent } from "./fileContent";

/** 만들 때 붙은 이름 그대로인가 */
export const isUnnamed = ({ name, ext }: Pick<TDriveItem, "name" | "ext">): boolean => {
  const stem = nameParts(name, ext).stem.replace(/ \(\d+\)$/, "");
  return NEW_FILES.some(({ mode }) => stem === i18n.t(`editor:mode.new.${mode}`));
};

export type TRename = (name: string, options?: { keepBoth?: boolean }) => Promise<void>;

const useAutoName = (item: TDriveItem, mode: TFileMode, onRename?: TRename) => {
  /** 사람이 이름을 지었다. 그 답이 오기 전에 저장이 끝나도 덮지 않는다. */
  const named = useRef(false);
  return {
    rename:
      onRename &&
      ((name: string) => {
        named.current = true;
        return onRename(name);
      }),
    /** 저장한 내용으로 이름을 짓는다. 부탁받은 일이 아니라, 못 하면 있던 이름으로 둔다. */
    nameBy: async (content: TContent) => {
      if (!onRename || named.current || !isUnnamed(item)) return;
      try {
        const title = titleOfContent(mode, content);
        if (!title) return;
        named.current = true;
        await onRename(fileNameOf(title, nameParts(item.name, item.ext).stem, item.ext ?? ""), { keepBoth: true });
      } catch (error) {
        console.warn("DRIVE_AUTO_NAME", error);
      }
    },
  };
};

export default useAutoName;
