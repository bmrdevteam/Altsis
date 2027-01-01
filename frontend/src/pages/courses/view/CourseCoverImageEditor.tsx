import i18n from "i18n";
import React, { useEffect, useRef, useState } from "react";
import DriveAttach from "components/drive/attach/DriveAttach";
import { isPictureName } from "components/drive/attach/attachFiles";
import Svg from "assets/svg/Svg";
import style from "./courseCoverImageEditor.module.scss";

type Props = {
  coverImage?: string;
  coverColor?: string;
  onImageSelected: (file: File) => void;
  onImageUrlSet: (url: string) => void;
  onImageRemoved: () => void;
  onColorChanged: (color: string) => void;
};

const correctForm = /(jpeg|jpg|webp|png)$/;

/** 고를 수 있는 바탕색. name은 사전 courses:cover.colorName의 키다. */
const PRESETS = [
  { color: "#6366f1", name: "indigo" },
  { color: "#8b5cf6", name: "violet" },
  { color: "#ec4899", name: "pink" },
  { color: "#14b8a6", name: "teal" },
  { color: "#f59e0b", name: "amber" },
  { color: "#3b82f6", name: "blue" },
  { color: "#10b981", name: "green" },
  { color: "#ef4444", name: "red" },
  { color: "#78716c", name: "gray" },
  { color: "#0ea5e9", name: "sky" },
] as const;
const isPreset = (color: string) => PRESETS.some((preset) => preset.color === color);

const CourseCoverImageEditor = ({
  coverImage,
  coverColor,
  onImageSelected,
  onImageUrlSet,
  onImageRemoved,
  onColorChanged,
}: Props) => {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [tab, setTab] = useState<"file" | "url">("file");
  const [previewUrl, setPreviewUrl] = useState<string | undefined>(coverImage);
  const [urlInput, setUrlInput] = useState<string>(
    coverImage &&
      !coverImage.includes("/original/") &&
      !coverImage.includes("/thumb/")
      ? coverImage
      : ""
  );
  const [selectedColor, setSelectedColor] = useState<string>(coverColor || "");

  useEffect(() => {
    setSelectedColor(coverColor || "");
  }, [coverColor]);

  const chooseFile = (file?: File) => {
    if (!file) return;

    if (!file.type.match(correctForm)) {
      alert(i18n.t("courses:cover.badType"));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert(i18n.t("courses:cover.tooLarge"));
      return;
    }

    setPreviewUrl(URL.createObjectURL(file));
    setUrlInput("");
    onImageSelected(file);
  };

  const handleUrlApply = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setPreviewUrl(trimmed);
    onImageUrlSet(trimmed);
    if (fileInput.current) fileInput.current.value = "";
  };

  const handleRemove = () => {
    setPreviewUrl(undefined);
    setUrlInput("");
    onImageRemoved();
    if (fileInput.current) fileInput.current.value = "";
  };

  const handleColorSelect = (color: string) => {
    setSelectedColor(color);
    onColorChanged(color);
  };

  return (
    <div className={style.editor_container}>
      <div className={style.tabs}>
        <button
          className={`${style.tab} ${tab === "file" ? style.active : ""}`}
          onClick={() => setTab("file")}
          type="button"
        >
          {i18n.t("courses:cover.upload")}
        </button>
        <button
          className={`${style.tab} ${tab === "url" ? style.active : ""}`}
          onClick={() => setTab("url")}
          type="button"
        >
          {i18n.t("courses:cover.url")}
        </button>
      </div>

      <div className={style.editor_content}>
        {previewUrl ? (
          <div className={style.preview_container}>
            <img
              src={previewUrl}
              alt="cover preview"
              className={style.preview_image}
            />
            <button type="button" className={style.remove_btn} aria-label={i18n.t("common:ui.table.delete")} onClick={handleRemove}>
              <Svg type="x" width="16px" height="16px" />
            </button>
          </div>
        ) : tab === "file" ? (
          <button
            type="button"
            className={style.upload_area}
            onClick={() => fileInput.current?.click()}
          >
            <Svg type="image" width="24px" height="24px" />
            <span>{i18n.t("courses:cover.imageUpload")}</span>
          </button>
        ) : (
          <div className={style.url_input_area}>
            <input
              type="text"
              className={style.url_input}
              placeholder="https://..."
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleUrlApply();
              }}
            />
            <button
              className={style.url_apply_btn}
              onClick={handleUrlApply}
              type="button"
            >
              {i18n.t("courses:cover.apply")}
            </button>
          </div>
        )}
        {!previewUrl && tab === "file" && (
          <DriveAttach max={1} accepts={isPictureName} onFiles={([file]) => chooseFile(file)} />
        )}
        <input
          type="file"
          ref={fileInput}
          accept="image/png,image/jpeg,image/jpg,image/webp"
          style={{ display: "none" }}
          onChange={(e) => chooseFile(e.target.files?.[0])}
        />
      </div>

      <div className={style.color_section}>
        <div className={style.color_label}>{i18n.t("courses:cover.placeholderColor")}</div>
        <div className={style.color_picker} role="group" aria-label={i18n.t("courses:cover.placeholderColor")}>
          {PRESETS.map(({ color, name }) => (
            <button
              type="button"
              key={color}
              aria-label={i18n.t(`courses:cover.colorName.${name}`)}
              aria-pressed={selectedColor === color}
              className={`${style.color_swatch} ${
                selectedColor === color ? style.selected : ""
              }`}
              style={{ backgroundColor: color }}
              onClick={() => handleColorSelect(color)}
            />
          ))}
          <label className={style.custom_color_wrapper}>
            <input
              type="color"
              className={style.custom_color_input}
              aria-label={i18n.t("courses:cover.customColor")}
              value={selectedColor || "#6366f1"}
              onChange={(e) => handleColorSelect(e.target.value)}
            />
            <div
              className={`${style.color_swatch} ${style.custom_swatch}`}
              style={{
                backgroundColor:
                  selectedColor && !isPreset(selectedColor)
                    ? selectedColor
                    : undefined,
              }}
            >
              <Svg type="plus" width="14px" height="14px" />
            </div>
          </label>
        </div>
      </div>
    </div>
  );
};

export default CourseCoverImageEditor;
