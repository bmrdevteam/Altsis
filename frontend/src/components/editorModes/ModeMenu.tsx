import { ComponentProps, ReactNode } from "react";
import FloatingPanel from "components/floating/FloatingPanel";
import useMenuPanel from "components/floating/useMenuPanel";
import ModePicker from "./ModePicker";
import style from "./editorModes.module.scss";

type Props = Omit<ComponentProps<typeof ModePicker>, "inMenu"> & {
  /** 여는 단추 */
  className: string;
  label: string;
  children: ReactNode;
  disabled?: boolean;
};

/** 단추를 누르면 형태를 고르는 칸이 바로 아래에 펼쳐진다. 휴대폰에서도 같다. */
const ModeMenu = ({ className, label, children, disabled, onPick, rows = [], ...picker }: Props) => {
  const { open, toggle, close, anchor, panel, onKeyDown } = useMenuPanel();
  return (
    <>
      <button ref={anchor} type="button" className={className} title={label} aria-label={label} aria-haspopup="menu" aria-expanded={open} disabled={disabled} onClick={toggle}>
        {children}
      </button>
      {open && (
        <FloatingPanel anchorRef={anchor} panelRef={panel} className={style.menu} minWidth={364} maxWidth={364} overlap>
          <div role="menu" aria-label={label} onKeyDown={onKeyDown}>
            <ModePicker
              {...picker}
              inMenu
              onPick={(mode) => {
                close();
                onPick(mode);
              }}
              rows={rows.map((row) => ({
                ...row,
                run: () => {
                  close();
                  row.run();
                },
              }))}
            />
          </div>
        </FloatingPanel>
      )}
    </>
  );
};

export default ModeMenu;
