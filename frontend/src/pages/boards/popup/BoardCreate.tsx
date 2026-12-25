/**
 * @file Board Create Popup
 *
 * @author
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 */

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Button from "components/button/Button";
import Textarea from "components/textarea/Textarea";
import CourseCoverImageEditor from "pages/courses/view/CourseCoverImageEditor";
import { saveBoardCover } from "./saveBoardCover";
import BoardStartBar from "./BoardStartBar";
import { TBoardContentViewMode, TBoardScope } from "types/board";
import { getBoardPlaceholderColor } from "utils/boardCoverColor";
import bStyle from "../boards.module.scss";

type Props = {
  setState: (state: boolean) => void;
  onSuccess?: () => void;
};

const BoardCreatePopup = ({ setState, onSuccess }: Props) => {
  const { t } = useTranslation("boards");
  const { currentSchool, currentSeason, currentRegistration } = useAuth();
  const { BoardAPI } = useAPIv2();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [coverColor, setCoverColor] = useState("");
  const [coverColorTouched, setCoverColorTouched] = useState(false);
  const [scope, setScope] = useState<TBoardScope>("school");
  const [contentViewMode, setContentViewMode] =
    useState<TBoardContentViewMode>("table");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // 이미지 파일/URL은 보드 생성 후 업로드
  const coverFileRef = useRef<File | null>(null);
  const coverUrlRef = useRef<string>("");

  const seasonId = currentRegistration?.season || currentSeason?._id;
  const seasonLabel =
    currentSeason?.year && currentSeason?.term
      ? `${currentSeason.year} ${currentSeason.term}`
      : t("create.thisSeason");

  // 색상을 직접 고르지 않으면 보드 이름으로 플레이스홀더 색 자동 지정
  useEffect(() => {
    if (coverColorTouched) return;
    const trimmed = name.trim();
    setCoverColor(trimmed ? getBoardPlaceholderColor(trimmed) : "");
  }, [name, coverColorTouched]);

  const handleSubmit = async () => {
    if (!name.trim()) {
      alert(t("manage.nameRequired"));
      return;
    }

    if (!currentSchool) {
      alert(t("create.noSchool"));
      return;
    }

    if (scope === "season" && !seasonId) {
      alert(t("create.noSeason"));
      return;
    }

    setIsSubmitting(true);

    const resolvedCoverColor =
      coverColor.trim() || getBoardPlaceholderColor(name.trim());

    try {
      const { board } = await BoardAPI.CBoard({
        data: {
          school: currentSchool._id,
          name: name.trim(),
          description: description.trim(),
          coverColor: resolvedCoverColor,
          contentViewMode,
          scope,
          ...(scope === "season" ? { season: seasonId } : {}),
        },
      });

      // 커버 그림(파일·주소)은 관리 창과 같은 저장으로(#2587)
      await saveBoardCover(BoardAPI, board._id, { file: coverFileRef.current, url: coverUrlRef.current });

      alert(t("create.created"));
      setState(false);
      onSuccess?.();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Popup
      setState={setState}
      title={t("create.title")}
      closeBtn
      style={{ maxWidth: "500px", width: "100%" }}
      footer={
        <div
          style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}
        >
          <Button type="ghost" onClick={() => setState(false)}>
            {t("manage.cancel")}
          </Button>
          <Button type="ghost" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? t("create.creating") : t("create.create")}
          </Button>
        </div>
      }
    >
      <div>
        {/* 템플릿·파일로 시작하기(#2822) */}
        {currentSchool && (
          <BoardStartBar
            schoolId={currentSchool._id}
            seasonId={seasonId}
            disabled={isSubmitting}
            onCreated={() => {
              alert(t("create.created"));
              setState(false);
              onSuccess?.();
            }}
          />
        )}
        <div style={{ marginBottom: "16px" }}>
          <Input
            label={t("manage.name")}
            placeholder={t("manage.namePlaceholder")}
            onChange={(e: any) => setName(e.target.value)}
            required
          />
        </div>
        <div style={{ marginBottom: "16px" }}>
          <Textarea
            label={t("manage.desc")}
            placeholder={t("manage.descPlaceholder")}
            onChange={(e: any) => setDescription(e.target.value)}
          />
        </div>
        <div style={{ marginBottom: "16px" }}>
          <div
            style={{
              display: "block",
              fontSize: "14px",
              fontWeight: 500,
              marginBottom: "6px",
            }}
          >
            {t("manage.scope")}
          </div>
          <div className={bStyle.segmentGroup}>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                scope === "school" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setScope("school")}
            >
              {t("manage.scopeAll")}
            </button>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                scope === "season" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setScope("season")}
              disabled={!seasonId}
            >
              {t("create.scopeSeasonOnly")}
            </button>
          </div>
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-color-2)",
              marginTop: "6px",
              marginBottom: 0,
            }}
          >
            {scope === "season"
              ? t("create.seasonNote", { season: seasonLabel })
              : t("create.allNote")}
          </p>
        </div>
        <div style={{ marginBottom: "16px" }}>
          <div
            style={{
              display: "block",
              fontSize: "14px",
              fontWeight: 500,
              marginBottom: "6px",
            }}
          >
            {t("manage.docsView")}
          </div>
          <div className={bStyle.segmentGroup}>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                contentViewMode === "table" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setContentViewMode("table")}
            >
              {t("manage.table")}
            </button>
            <button
              type="button"
              className={`${bStyle.segmentBtn} ${
                contentViewMode === "blog" ? bStyle.segmentBtnActive : ""
              }`}
              onClick={() => setContentViewMode("blog")}
            >
              {t("manage.blog")}
            </button>
          </div>
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-color-2)",
              marginTop: "6px",
              marginBottom: 0,
            }}
          >
            {t("create.viewDefault")}
          </p>
        </div>
        <div>
          <label
            style={{
              display: "block",
              fontSize: "14px",
              fontWeight: 500,
              marginBottom: "6px",
            }}
          >
            {t("create.coverOptional")}
          </label>
          <p
            style={{
              fontSize: "12px",
              color: "var(--text-color-2)",
              margin: "0 0 8px",
            }}
          >
            {t("create.coverNote")}
          </p>
          <CourseCoverImageEditor
            coverColor={coverColor}
            onImageSelected={(file) => {
              coverFileRef.current = file;
              coverUrlRef.current = "";
            }}
            onImageUrlSet={(url) => {
              coverUrlRef.current = url;
              coverFileRef.current = null;
            }}
            onImageRemoved={() => {
              coverFileRef.current = null;
              coverUrlRef.current = "";
            }}
            onColorChanged={(color) => {
              setCoverColorTouched(true);
              setCoverColor(color);
            }}
          />
        </div>
      </div>
    </Popup>
  );
};

export default BoardCreatePopup;
