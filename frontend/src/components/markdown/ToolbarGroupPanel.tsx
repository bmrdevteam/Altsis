import { useEffect, useRef } from "react";
import style from "./markdown.module.scss";

type Props = {
  onClose: () => void;
  children: React.ReactNode;
};

/**
 * 새 디자인 스타일 툴바의 묶음 패널(Aa▾, ≡▾, 목록▾).
 * 안에 기존 단추를 한 줄로 늘어놓는다. 안쪽 드롭다운은 패널 안에 그려지므로
 * 패널 바깥을 눌렀을 때만 닫는다. 트리거 단추는 부모 툴바가 토글한다.
 */
const ToolbarGroupPanel = ({ onClose, children }: Props) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target)) return;
      if (ref.current?.parentElement?.contains(target)) return;
      onClose();
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      className={style.toolbarGroupPanel}
      data-editor-popup
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </div>
  );
};

export default ToolbarGroupPanel;
