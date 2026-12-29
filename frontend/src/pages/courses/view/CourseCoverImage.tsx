import { CSSProperties, useState } from "react";
import ImageLightbox from "layout/navbar/ImageLightbox";
import style from "./courseCoverImage.module.scss";

type Props = {
  coverImage?: string;
  coverColor?: string;
  classTitle: string;
  syllabusId: string;
};

const fallbackColors = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f59e0b",
  "#3b82f6",
  "#10b981",
  "#ef4444",
];

function getColorFromId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = id.charCodeAt(i) + ((hash << 5) - hash);
  }
  return fallbackColors[Math.abs(hash) % fallbackColors.length];
}

/** 수업 색: 지정한 표지 색, 없으면 수업 id로 정한 기본 색 */
export function getCourseColor(
  coverColor: string | undefined,
  id: string,
): string {
  return coverColor || getColorFromId(id);
}

/** 수업 머리 띠가 쓰는 CSS 변수 --course-color */
export function courseColorStyle(
  coverColor: string | undefined,
  id: string,
): CSSProperties {
  return { "--course-color": getCourseColor(coverColor, id) } as CSSProperties;
}

/** 표지에 적을 두 글자. 앞에 붙인 「[1학년]」 같은 묶음 이름은 건너뛴다. */
export function courseInitials(title: string): string {
  const name = title.trim();
  const bare = name.replace(/^(?:[[(【〔].*?[\])】〕]\s*)+/, "") || name;
  return Array.from(bare.replace(/^[^\p{L}\p{N}]+/u, "") || bare)
    .slice(0, 2)
    .join("");
}

const CourseCoverImage = ({
  coverImage,
  coverColor,
  classTitle,
  syllabusId,
}: Props) => {
  const [lightboxActive, setLightboxActive] = useState(false);
  const [imgError, setImgError] = useState(false);

  const showPlaceholder = !coverImage || imgError;
  const placeholderBg = getCourseColor(coverColor, syllabusId);

  return (
    <>
      <div
        className={style.cover_container}
        onClick={() => {
          if (!showPlaceholder) setLightboxActive(true);
        }}
        style={showPlaceholder ? { cursor: "default" } : undefined}
      >
        {showPlaceholder ? (
          <div
            className={style.cover_placeholder}
            style={{ backgroundColor: placeholderBg }}
          >
            <span className={style.cover_initials}>
              {courseInitials(classTitle)}
            </span>
          </div>
        ) : (
          <img
            src={coverImage}
            alt={classTitle}
            className={style.cover_image}
            onError={(e) => {
              const src = e.currentTarget.src;
              if (src.includes("/thumb/")) {
                e.currentTarget.src = src.replace("/thumb/", "/original/");
              } else {
                setImgError(true);
              }
            }}
          />
        )}
      </div>

      {lightboxActive && coverImage && (
        <ImageLightbox
          imageUrl={coverImage.replace("/thumb/", "/original/")}
          onClose={() => setLightboxActive(false)}
        />
      )}
    </>
  );
};

export default CourseCoverImage;
