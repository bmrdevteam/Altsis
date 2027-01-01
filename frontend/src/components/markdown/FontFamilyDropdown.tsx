import i18n from "i18n";
import { useRef } from "react";
import { useDropdownClose } from "./hooks/useDropdownClose";
import { useKeepInView } from "./hooks/useKeepInView";
import style from "./markdown.module.scss";
import { FONT_OPTIONS, canonicalFontFamily } from "./editorFonts";

type Props = {
  currentFamily: string | null;
  onSelect: (family: string | null) => void;
  onClose: () => void;
};

const FontFamilyDropdown = ({ currentFamily, onSelect, onClose }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  useKeepInView(ref);
  useDropdownClose(ref, onClose);
  const active = canonicalFontFamily(currentFamily);

  return (
    <div
      className={style.headingDropdown}
      ref={ref}
      data-editor-popup
      onMouseDown={(e) => e.preventDefault()}
    >
      {FONT_OPTIONS.map((opt) => {
        const isActive = opt.family == null ? !active : active === opt.family;
        return (
          <button
            key={opt.id}
            type="button"
            className={`${style.headingDropdownItem} ${
              isActive ? style.headingDropdownItemActive : ""
            }`}
            style={opt.family ? { fontFamily: opt.family } : undefined}
            onClick={() => {
              onSelect(opt.family);
              onClose();
            }}
          >
            {i18n.t(opt.label)}
          </button>
        );
      })}
    </div>
  );
};

export default FontFamilyDropdown;
