import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import UserTextTrans from "i18n/UserTextTrans";
import { BOARD_TAB, courseBoardTabName } from "utils/boardTabs";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import Popup from "components/popup/Popup";
import Button from "components/button/Button";
import Input from "components/input/Input";
import Select from "components/select/Select";
import Svg from "assets/svg/Svg";
import mergeStyle from "components/mergeFilter/mergeFilter.module.scss";
import { TBoard } from "types/board";
import { TSyllabus } from "types/syllabuses";
import { TSeason } from "types/seasons";
import _ from "lodash";

type Step = "name" | "done" | "link";

type Props = {
  sourceBoard: TBoard;
  setState: (open: boolean) => void;
  onSuccess?: (board: TBoard) => void;
};

/** 선택한 시즌의 보드 없는 담당/개설 수업 목록 */
export const useLinkableSyllabuses = (
  enabled: boolean,
  seasonId: string | undefined
) => {
  const { currentUser } = useAuth();
  const { SyllabusAPI } = useAPIv2();
  const [items, setItems] = useState<TSyllabus[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !seasonId || !currentUser?._id) {
      setItems([]);
      return;
    }
    setLoading(true);
    const load = async () => {
      try {
        // 관리자여도 본인이 개설·지도교사인 수업만 (전체 학교 수업 연결 방지)
        const [created, mentoring] = await Promise.all([
          SyllabusAPI.RSyllabuses({
            query: { season: seasonId, user: currentUser._id },
          }),
          SyllabusAPI.RSyllabuses({
            query: { season: seasonId, teacher: currentUser._id },
          }),
        ]);
        const list = _.uniqBy(
          [...(created.syllabuses || []), ...(mentoring.syllabuses || [])],
          "_id"
        );
        const linkable = list.filter((s) => !s.altBoard);
        setItems(_.sortBy(linkable, ["classTitle"]));
      } catch (err) {
        ALERT_ERROR(err);
        setItems([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [enabled, seasonId, currentUser?._id]);

  return { items, loading };
};

type LinkPickerProps = {
  boardId: string;
  onLinked: (board: TBoard, syllabus: TSyllabus) => void;
  onCancel: () => void;
};

export const BoardLinkSyllabusPicker = ({
  boardId,
  onLinked,
  onCancel,
}: LinkPickerProps) => {
  const { t } = useTranslation("boards");
  const { currentSchool, currentRegistration, currentSeason } = useAuth();
  const { SyllabusAPI, SeasonAPI } = useAPIv2();
  const defaultSeasonId =
    currentRegistration?.season || currentSeason?._id || "";
  const [seasons, setSeasons] = useState<TSeason[]>([]);
  const [seasonId, setSeasonId] = useState(defaultSeasonId);
  const { items, loading } = useLinkableSyllabuses(true, seasonId || undefined);
  const [selectedId, setSelectedId] = useState<string>("");
  const [keyword, setKeyword] = useState("");
  const [linking, setLinking] = useState(false);

  useEffect(() => {
    if (!currentSchool?.school) return;
    SeasonAPI.RSeasons({ query: { school: currentSchool.school } })
      .then(({ seasons: list }) => {
        setSeasons(list || []);
        if (!seasonId && list?.[0]?._id) {
          setSeasonId(list[0]._id);
        }
      })
      .catch(ALERT_ERROR);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load seasons once per school
  }, [currentSchool?.school]);

  useEffect(() => {
    setSelectedId("");
    setKeyword("");
  }, [seasonId]);

  const seasonOptions = seasons.map((s) => ({
    text: `${s.year} ${s.term}`,
    value: s._id,
  }));

  const filteredItems = (() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return items;
    return items.filter((s) => {
      const title = (s.classTitle || "").toLowerCase();
      const teacher = (s.userName || "").toLowerCase();
      const subject = (s.subject || []).join(" ").toLowerCase();
      return (
        title.includes(kw) || teacher.includes(kw) || subject.includes(kw)
      );
    });
  })();

  useEffect(() => {
    if (selectedId && !filteredItems.some((s) => s._id === selectedId)) {
      setSelectedId("");
    }
  }, [keyword, items, selectedId, filteredItems]);

  const handleLink = async () => {
    if (!selectedId) {
      alert(t("duplicate.pickFirst"));
      return;
    }
    if (!boardId) {
      alert(t("duplicate.noBoard"));
      return;
    }
    setLinking(true);
    try {
      const { board, syllabus } = await SyllabusAPI.LinkSyllabusAltBoard({
        params: { _id: selectedId },
        data: { board: boardId },
      });
      const syl =
        (syllabus as TSyllabus) || items.find((s) => s._id === selectedId)!;
      onLinked(board, syl);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setLinking(false);
    }
  };

  return (
    <div style={{ padding: "4px 0" }}>
      <p
        style={{
          fontSize: 13,
          color: "var(--text-color-2)",
          marginBottom: 12,
          lineHeight: 1.5,
        }}
      >
        {t("duplicate.linkIntro")}
      </p>
      {seasonOptions.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <Select
            label={t("duplicate.season")}
            appearence="flat"
            options={seasonOptions}
            selectedValue={seasonId}
            onChange={(value: string) => setSeasonId(value)}
          />
        </div>
      )}
      {!loading && items.length > 0 && (
        <div className={mergeStyle.mergeSearchBar} style={{ marginBottom: 12 }}>
          <div className={mergeStyle.mergeSearchInputWrap}>
            <span className={mergeStyle.mergeSearchIcon}>
              <Svg type="search" width="18px" height="18px" />
            </span>
            <input
              className={mergeStyle.mergeSearchInput}
              type="search"
              placeholder={t("duplicate.search")}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
            />
          </div>
        </div>
      )}
      {loading ? (
        <div style={{ padding: 16, color: "var(--text-color-2)" }}>
          {t("duplicate.loading")}
        </div>
      ) : items.length === 0 ? (
        <div style={{ padding: 16, color: "var(--text-color-2)" }}>
          {t("duplicate.noneForSeason")}
        </div>
      ) : filteredItems.length === 0 ? (
        <div style={{ padding: 16, color: "var(--text-color-2)" }}>
          {t("duplicate.noneFiltered")}
        </div>
      ) : (
        <>
          {!selectedId && (
            <p
              style={{
                fontSize: 12,
                color: "var(--text-color-2)",
                marginBottom: 8,
              }}
            >
              {t("duplicate.pickHint")}
            </p>
          )}
          <div
            style={{
              maxHeight: 280,
              overflowY: "auto",
              border: "1px solid var(--border-color)",
              borderRadius: 8,
            }}
          >
            {filteredItems.map((s) => (
              <label
                key={s._id}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 10,
                  padding: "10px 12px",
                  cursor: "pointer",
                  borderBottom: "1px solid var(--border-color)",
                  background:
                    selectedId === s._id ? "var(--bg-color-2)" : "transparent",
                }}
              >
                <input
                  type="radio"
                  name="link-syllabus"
                  checked={selectedId === s._id}
                  onChange={() => setSelectedId(s._id)}
                  style={{ marginTop: 3 }}
                />
                <span>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    {s.classTitle}
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-color-2)",
                      marginTop: 2,
                    }}
                  >
                    {s.year} {s.term}
                    {s.userName ? ` · ${s.userName}` : ""}
                  </div>
                </span>
              </label>
            ))}
          </div>
        </>
      )}
      <div
        style={{
          display: "flex",
          justifyContent: "flex-end",
          gap: 8,
          marginTop: 16,
        }}
      >
        <Button type="ghost" onClick={onCancel} disabled={linking}>
          {t("manage.cancel")}
        </Button>
        <Button
          type="ghost"
          onClick={handleLink}
          disabled={linking || filteredItems.length === 0}
        >
          {linking ? t("duplicate.linking") : t("duplicate.link")}
        </Button>
      </div>
    </div>
  );
};

/**
 * 보드 복제 → (선택) 수업 연결 플로우
 */
const BoardDuplicateFlow = ({ sourceBoard, setState, onSuccess }: Props) => {
  const { t } = useTranslation("boards");
  const { BoardAPI } = useAPIv2();
  const navigate = useAppNavigate();
  const [step, setStep] = useState<Step>("name");
  const [name, setName] = useState(() => t("duplicate.copyName", { name: sourceBoard.name }));
  const [submitting, setSubmitting] = useState(false);
  const [cloned, setCloned] = useState<TBoard | null>(null);

  const handleDuplicate = async () => {
    if (!name.trim()) {
      alert(t("manage.nameRequired"));
      return;
    }
    setSubmitting(true);
    try {
      const { board } = await BoardAPI.DuplicateBoard({
        params: { _id: sourceBoard._id },
        data: { name: name.trim() },
      });
      setCloned(board);
      setStep("done");
      // 연결 플로우가 끝날 때까지 onSuccess는 호출하지 않음 (중간 이탈/리다이렉트 방지)
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSubmitting(false);
    }
  };

  const finishWithoutLink = () => {
    if (cloned) onSuccess?.(cloned);
    setState(false);
  };

  if (step === "name") {
    return (
      <Popup
        title={t("manage.dup.title")}
        setState={setState}
        closeBtn
        style={{ maxWidth: 440, width: "100%" }}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button type="ghost" onClick={() => setState(false)} disabled={submitting}>
              {t("manage.cancel")}
            </Button>
            <Button type="ghost" onClick={handleDuplicate} disabled={submitting}>
              {submitting ? t("duplicate.copying") : t("duplicate.copy")}
            </Button>
          </div>
        }
      >
        <div style={{ padding: "4px 0" }}>
          <p
            style={{
              fontSize: 13,
              color: "var(--text-color-2)",
              marginBottom: 12,
              lineHeight: 1.5,
            }}
          >
            {t("duplicate.intro")}
          </p>
          <Input
            label={t("duplicate.newName")}
            appearence="flat"
            defaultValue={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setName(e.target.value)
            }
          />
        </div>
      </Popup>
    );
  }

  if (step === "done" && cloned) {
    return (
      <Popup
        title={t("duplicate.doneTitle")}
        setState={(open: boolean) => {
          if (!open) finishWithoutLink();
        }}
        closeBtn
        style={{ maxWidth: 440, width: "100%" }}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <Button type="ghost" onClick={finishWithoutLink}>
              {t("duplicate.later")}
            </Button>
            <Button type="ghost" onClick={() => setStep("link")}>
              {t("manage.link.button")}
            </Button>
          </div>
        }
      >
        <div style={{ padding: "8px 4px", lineHeight: 1.6 }}>
          <UserTextTrans t={t} i18nKey="duplicate.done" values={{ name: cloned.name }} components={{ b: <strong /> }} />
          <br />
          <span style={{ fontSize: 13, color: "var(--text-color-2)" }}>
            {t("duplicate.doneNote")}
          </span>
        </div>
      </Popup>
    );
  }

  if (step === "link" && cloned) {
    return (
      <Popup
        title={t("manage.link.button")}
        setState={(open: boolean) => {
          if (!open) finishWithoutLink();
        }}
        closeBtn
        style={{ maxWidth: 480, width: "100%" }}
      >
        <BoardLinkSyllabusPicker
          boardId={cloned._id}
          onCancel={finishWithoutLink}
          onLinked={(board, syllabus) => {
            alert(t("manage.link.done", { name: syllabus.classTitle }));
            setState(false);
            // 수업 화면으로 이동 — 목록 새로고침용 onSuccess는 생략
            navigate(`/courses/mentoring/${syllabus._id}#${courseBoardTabName(BOARD_TAB.activities)}`);
          }}
        />
      </Popup>
    );
  }

  return null;
};

export default BoardDuplicateFlow;
