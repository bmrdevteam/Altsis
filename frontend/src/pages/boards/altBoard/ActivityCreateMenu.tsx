/**
 * @file 활동 만들기 단추와 메뉴: 새로 만들기 · 템플릿 · 파일(JSON)로 만들기.
 * 바깥을 누르거나 Esc를 누르면 닫는다.
 */
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import style from "./altBoard.module.scss";

type Props = {
  onCreateNew: () => void;
  onPickTemplate: () => void;
  onPickFile: () => void;
};

const ActivityCreateMenu = ({
  onCreateNew,
  onPickTemplate,
  onPickFile,
}: Props) => {
  const { t } = useTranslation("boards");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const items = [
    {
      key: "new",
      icon: "plus",
      label: t("activity.createNew"),
      run: onCreateNew,
    },
    {
      key: "template",
      icon: "article",
      label: t("activity.createFromTemplate"),
      run: onPickTemplate,
    },
    {
      key: "file",
      icon: "upload",
      label: t("activity.createFromFile"),
      run: onPickFile,
    },
  ];

  return (
    <div className={style.formCreateMenuWrap} ref={wrapRef}>
      <button
        type="button"
        className={`${style.formCardIconBtn} ${style.formCreateBtn}`}
        title={t("activity.create")}
        aria-label={t("activity.create")}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Svg type="plus" width="20px" height="20px" />
        <span className={style.modernOnly}>{t("activity.create")}</span>
      </button>
      {open && (
        <div className={style.formActionMenu} role="menu">
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              role="menuitem"
              className={style.formActionItem}
              onClick={() => {
                setOpen(false);
                item.run();
              }}
            >
              <Svg type={item.icon} width="16px" height="16px" />
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ActivityCreateMenu;
