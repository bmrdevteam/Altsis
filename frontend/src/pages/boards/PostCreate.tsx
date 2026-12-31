/**
 * @file Post Create/Edit Page
 *
 * @author
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 */

import { lastingFileUrls } from "utils/postFileUrl";
import { BOARD_TAB } from "utils/boardTabs";
import { Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Trans, useTranslation } from "react-i18next";
import i18n from "i18n";
import { formatTimeWith } from "i18n/format";
import { postWriteAlterLabel } from "./altBoard/boardAlterContext";
import { isSelectableUser } from "components/userActivation/userActivation";
import { useLocation, useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import _ from "lodash";

import style from "style/pages/enrollment.module.scss";

import Input from "components/input/Input";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import Autofill from "components/input/Autofill";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { MarkdownEditor } from "components/markdown";
import { removeEditorDraft } from "components/markdown/hooks/useEditorDraft";
import EmbedDialog from "components/markdown/EmbedDialog";
import useRegisterAlterDocument from "hooks/useRegisterAlterDocument";
import useSourceAlter from "hooks/useSourceAlter";
import useSaveKey from "hooks/useSaveKey";
import usePostEditGuard from "./usePostEditGuard";
import { isSourceMode, TEditorMode } from "components/editorModes/editorModes";
import ModeDraftBanner from "components/editorModes/ModeDraftBanner";
import ModeIcon from "components/editorModes/ModeIcon";
import useModeDraft, { contentOfDraft } from "components/editorModes/useModeDraft";
import { draftFor } from "components/editorModes/sources";
import type { TDocStart, TOpenedStart } from "./postMode/docStart";
import useDocFileTools from "./postMode/useDocFileTools";
import { RibbonHostProvider } from "components/editorRibbon/ribbonHost";
import LookButton from "components/samples/LookButton";
import DocLookFrame, { useDocLook } from "./postMode/DocLookFrame";
import PostSourcePane from "./postMode/PostSourcePane";
import SourceLossDialog from "./postMode/SourceLossDialog";
import useAskedMode from "./postMode/useAskedMode";
import usePostMode from "./postMode/usePostMode";
import { postTargetCheck, readPostPermission } from "./postPermission";

import { TBoard, TBoardMembers, TMemberUser } from "types/board";
import { TAltForm } from "types/altForm";
import { TPost, TPostAttachment } from "types/post";
import { getBoardDocsListPath } from "utils/boardCoursePath";
import Popup from "components/popup/Popup";
import surveyStyle from "./survey/survey.module.scss";
import splitStyle from "./altBoard/docsSplit.module.scss";
import frame from "./postMode/composeFrame.module.scss";
import DocsMenu from "./altBoard/DocsMenu";
import useDriveAttach from "components/drive/attach/useDriveAttach";

/** 저장하며 공개 여부를 어떻게 할지: keep=그대로, private=비공개, public=공개 */
type TVisibility = "keep" | "private" | "public";

export type PostCreateProps = TDocStart & {
  boardId?: string;
  postId?: string;
  embedded?: boolean;
  onBack?: () => void;
  /** 저장/공개 후 상세로 */
  onSaved?: (postId: string) => void;
  /** 새 문서를 처음 저장했다. 이 화면은 그대로 두고 이어 고치므로 끼운 화면은 이 부품의 key를 바꾸지 않는다. */
  onCreated?: (postId: string) => void;
  /** 저장된 문서를 다른 모드의 새 문서로 옮겨 쓸 때 */
  onStartNew?: (start: TDocStart) => void;
  /** "split": 문서 탭 새 디자인 — 왼쪽 목록 옆 본문 칸 */
  variant?: "page" | "split";
  /** 끼운 화면이 이 화면을 닫기 전에 부른다: 고친 것이 있으면 묻고, 나가도 되면 true */
  confirmLeaveRef?: Ref<() => boolean>;
};

const PostCreate = ({
  boardId: boardIdProp,
  postId: postIdProp,
  embedded = false,
  onBack,
  onSaved,
  onCreated,
  onStartNew,
  importedMarkdown,
  importedTitle,
  importedMode,
  importedFile,
  variant = "page",
  confirmLeaveRef,
}: PostCreateProps = {}) => {
  const { t } = useTranslation("boards");
  const isSplit = variant === "split";
  const navigate = useAppNavigate();
  const location = useLocation();
  const params = useParams<{
    boardId: string;
    postId?: string;
  }>();
  const boardId = boardIdProp ?? params.boardId;
  /** 여기서 처음 저장해 생긴 문서. 화면을 새로 열지 않고 이 문서를 이어 고친다. */
  const [madeId, setMadeId] = useState<string>();
  const postId = postIdProp ?? params.postId ?? madeId;
  const { currentSchool, currentUser } = useAuth();
  const { BoardAPI, PostAPI, UserAPI, ChatAPI, AltFormAPI } = useAPIv2();

  const [board, setBoard] = useState<TBoard | null>(null);
  const [altForms, setAltForms] = useState<TAltForm[]>([]);
  const [showFieldCopy, setShowFieldCopy] = useState(false);
  const [copiedHint, setCopiedHint] = useState<string | null>(null);

  /** 새 문서가 가지고 시작하는 것(가져온 파일, 다른 모드에서 옮긴 내용). 처음 한 번만 본다. */
  const [docStart] = useState<TDocStart | null>(() => {
    const given: TDocStart = { importedMarkdown, importedTitle, importedMode, importedFile };
    const start = importedMarkdown || importedMode ? given : (location.state as TDocStart | null);
    return !postId && (start?.importedMarkdown || start?.importedMode) ? start : null;
  });
  const [title, setTitle] = useState(docStart?.importedTitle || "");
  const [content, setContent] = useState(
    (!isSourceMode(docStart?.importedMode) && docStart?.importedMarkdown) || ""
  );
  const modes = usePostMode(docStart ?? {}, () => editGuard.markContentEdited());
  const isSource = !!modes.source;
  useAskedMode(!embedded && !postId, modes.show);
  const docLook = useDocLook(isSource ? "" : content);

  useRegisterAlterDocument({
    enabled: !!boardId && !isSource,
    label: postWriteAlterLabel(board?.name),
    boardId,
    boardName: board?.name,
    getDocument: () => ({ title, content }),
    setTitle,
    setContent: (next: string) => {
      editGuard.markContentEdited();
      setContent(next);
    },
  });
  useSourceAlter({ modes, boardId, boardName: board?.name, label: postWriteAlterLabel(board?.name), title, setTitle });

  // 읽기 권한: 특정 대상만 설정 여부
  const [useSpecificPermission, setUseSpecificPermission] = useState(false);
  const [permissionRead, setPermissionRead] = useState<TBoardMembers>({
    groups: { manager: true, teacher: true, student: true },
    users: [],
  });

  const [userList, setUserList] = useState<any[]>([]);
  const [showPermissionPopup, setShowPermissionPopup] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  /** 문서·보드를 불러오지 못함. 이때는 고치거나 저장하지 못하게 한다: 처음 값(공개·빈 읽기 대상)으로 저장돼 비공개 문서가 공개로 바뀌었다(#2515). */
  const [loadFailed, setLoadFailed] = useState(false);
  /** 저장하는 중이면 무엇을 하는지. opening은 저장한 뒤 이 화면을 떠난다. */
  const [submitting, setSubmitting] = useState<TVisibility | "opening" | null>(null);
  const isSubmitting = submitting !== null;
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  /** 비공개(true) / 공개(false). 신규는 비공개 */
  const [isDraft, setIsDraft] = useState(!postId);

  // 첨부파일
  const [attachments, setAttachments] = useState<TPostAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // 첨부파일 미리보기 URL 캐시 (서명 URL)
  const [previewUrls, setPreviewUrls] = useState<Record<string, string>>({});
  // OG 이미지 로드 실패 추적
  const [brokenOgImages, setBrokenOgImages] = useState<Set<number>>(new Set());
  // 링크/YouTube/HTML 임베드 첨부 팝업
  const [showLinkPopup, setShowLinkPopup] = useState(false);
  const [showYoutubePopup, setShowYoutubePopup] = useState(false);
  const [showHtmlEmbedPopup, setShowHtmlEmbedPopup] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [isFetchingOg, setIsFetchingOg] = useState(false);

  const isEditMode = !!postId;

  const editGuard = usePostEditGuard({
    isLoading,
    postId,
    title,
    content,
    attachments,
    useSpecificPermission,
    permissionRead,
    hasUnsavedSource: modes.hasUnsaved,
  });
  /** 글 임시글의 열쇠. 학교 공용 PC에서 앞사람이 쓰던 글이 보이지 않게 사람마다 따로 둔다. */
  const textDraftKey = `${currentUser?._id}-${boardId}-${postId || "new"}`;
  const sourceDraft = useModeDraft({
    active: !isLoading && !loadFailed,
    userId: currentUser?._id,
    place: `post:${boardId}-${postId || "new"}`,
    title,
    revision: editGuard.baseRevision,
    source: modes,
  });
  const restoreSource = async () => {
    const draft = sourceDraft.found;
    if (!draft || !isSourceMode(draft.mode)) return;
    try {
      const content = await contentOfDraft(draft);
      sourceDraft.take();
      if (draft.title) setTitle(draft.title);
      if (postId) editGuard.setBaseRevision(draft.revision);
      modes.restore(draft.mode, content);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };
  useImperativeHandle(confirmLeaveRef, () => editGuard.confirmLeave);

  const goDocsList = () => {
    if (onBack) {
      if (!editGuard.confirmLeave()) return;
      onBack();
      return;
    }
    navigate(
      board
        ? getBoardDocsListPath(board)
        : `/boards/${boardId}#${BOARD_TAB.docs}`
    );
  };

  const goView = (id: string) => {
    if (onSaved) {
      onSaved(id);
      return;
    }
    navigate(`/boards/${boardId}/post/${id}`);
  };

  const goEdit = (id: string) => {
    if (onCreated) {
      setMadeId(id);
      onCreated(id);
      return;
    }
    alert(t("compose.saved"));
    navigate(`/boards/${boardId}/edit/${id}`, { replace: true });
  };

  // 가지고 시작한 것을 주소의 state에서 지운다. 전에 쓰다 남은 임시글은 지우지 않고 복원할지 고르게 둔다.
  useEffect(() => {
    if (embedded) return;
    if (!docStart || !boardId) return;
    navigate(location.pathname + location.search, {
      replace: true,
      state: null,
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isLoading && boardId) {
      const promises: Promise<any>[] = [
        BoardAPI.RBoard({ params: { _id: boardId } }),
        UserAPI.RUsers({ query: { sid: currentSchool?.school } }),
      ];

      if (postId) {
        promises.push(PostAPI.RPost({ params: { _id: postId } }));
      }

      Promise.all(promises)
        .then(([boardRes, usersRes, postRes]) => {
          const loadedBoard: TBoard = boardRes.board;
          setBoard(loadedBoard);
          setUserList(usersRes.users || []);

          if (postRes?.post) {
            const post: TPost = postRes.post;
            editGuard.setBaseRevision(post.revision);
            setTitle(post.title);
            setIsDraft(!!post.isDraft);
            // S3 서명 URL → 만료되지 않는 리다이렉트 URL로 변환
            setContent(lastingFileUrls(post.content));

            // 첨부파일 로드 + 이미지 미리보기 URL 설정
            if (post.attachments && post.attachments.length > 0) {
              setAttachments(modes.load(post));
              // 이미지 미리보기용 리다이렉트 URL 생성
              const imageUrls: Record<string, string> = {};
              post.attachments.forEach((file) => {
                if (file.key && file.mimeType?.startsWith("image/")) {
                  imageUrls[file.key] = `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(file.key)}`;
                }
              });
              setPreviewUrls(imageUrls);
            }

            const permission = readPostPermission(post);
            setUseSpecificPermission(permission.useSpecific);
            setPermissionRead(permission.permissionRead);
          } else {
            // 신규 작성: 전체 멤버 대상 (기본값)
            setPermissionRead({
              groups: { manager: false, teacher: false, student: false },
              users: [],
            });
          }

          setLoadFailed(false);
          setIsLoading(false);
        })
        .catch((err) => {
          ALERT_ERROR(err);
          setLoadFailed(true);
          setIsLoading(false);
        });
    }
  }, [isLoading, boardId, postId]);

  // Alt Board: 양식·필드 복사 목록
  useEffect(() => {
    if (board?.boardMode === "alt" && boardId) {
      AltFormAPI.RAltForms({ query: { board: boardId } })
        .then(({ forms }) => setAltForms(forms))
        .catch(() => {});
    }
  }, [board]);

  const copyMergeToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedHint(token);
      window.setTimeout(() => setCopiedHint(null), 1500);
    } catch {
      alert(t("compose.clipFailed"));
    }
  };

  // 첨부파일 업로드
  const handleFileSelect = async (files: ArrayLike<File> | null) => {
    if (!files || files.length === 0) return;

    setIsUploading(true);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      if (file.size > 20 * 1024 * 1024) {
        alert(t("compose.fileTooLarge", { name: file.name }));
        continue;
      }

      try {
        const formData = new FormData();
        formData.append("file", file);

        const result = await PostAPI.CUploadPostFile({ data: formData });

        setAttachments((prev) => [
          ...prev,
          {
            url: result.url,
            fileName: result.fileName,
            fileSize: result.fileSize,
            mimeType: result.mimeType,
            key: result.key,
          },
        ]);

        // 이미지 미리보기 URL 저장 (리다이렉트 URL 사용)
        if (result.mimeType?.startsWith("image/")) {
          setPreviewUrls((prev) => ({
            ...prev,
            [result.key]: `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(result.key)}`,
          }));
        }
      } catch (err) {
        ALERT_ERROR(err);
      }
    }

    setIsUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const driveAttach = useDriveAttach({ boardId, onFiles: handleFileSelect });

  const handleRemoveAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  // 에디터 이미지 업로드 콜백
  const handleEditorImageUpload = async (
    file: File
  ): Promise<string | null> => {
    try {
      const formData = new FormData();
      formData.append("file", file);

      const result = await PostAPI.CUploadPostFile({ data: formData });

      // 첨부파일 목록에도 추가
      setAttachments((prev) => [
        ...prev,
        {
          url: result.url,
          fileName: result.fileName,
          fileSize: result.fileSize,
          mimeType: result.mimeType,
          key: result.key,
        },
      ]);

      // 이미지 미리보기 URL 저장 (프록시 URL 사용)
      if (result.mimeType?.startsWith("image/")) {
        setPreviewUrls((prev) => ({
          ...prev,
          [result.key]: `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(result.key)}`,
        }));
      }

      // 만료되지 않는 프록시 URL 반환
      return `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(result.key)}`;
    } catch (err) {
      ALERT_ERROR(err);
      return null;
    }
  };

  // 드래그앤드롭
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files);
  };

  // YouTube 영상 ID 추출
  const extractYoutubeVideoId = (url: string): string | null => {
    const patterns = [
      /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    ];
    for (const pattern of patterns) {
      const match = url.match(pattern);
      if (match) return match[1];
    }
    return null;
  };

  // 링크 첨부 추가
  const handleAddLink = async () => {
    if (!linkUrl.trim()) return;

    let url = linkUrl.trim();
    if (!/^https?:\/\//i.test(url)) {
      url = "https://" + url;
    }

    try {
      new URL(url);
    } catch {
      alert(t("compose.badUrl"));
      return;
    }

    setIsFetchingOg(true);
    try {
      const ogData = await PostAPI.RPostOgMeta({ query: { url } });
      setAttachments((prev) => [
        ...prev,
        {
          type: "link",
          url,
          fileName: ogData.ogTitle || url,
          fileSize: 0,
          mimeType: "text/html",
          ogTitle: ogData.ogTitle || undefined,
          ogDescription: ogData.ogDescription || undefined,
          ogImage: ogData.ogImage || undefined,
        },
      ]);
    } catch {
      setAttachments((prev) => [
        ...prev,
        {
          type: "link",
          url,
          fileName: url,
          fileSize: 0,
          mimeType: "text/html",
        },
      ]);
    }
    setIsFetchingOg(false);
    setLinkUrl("");
    setShowLinkPopup(false);
  };

  // YouTube 첨부 추가
  const handleAddYoutube = async () => {
    if (!youtubeUrl.trim()) return;

    const videoId = extractYoutubeVideoId(youtubeUrl.trim());
    if (!videoId) {
      alert(t("compose.badYoutube"));
      return;
    }

    const cleanUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const thumbnail = `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;

    // noembed oEmbed API로 제목 가져오기 (YouTube OG는 봇 차단됨)
    let videoTitle = "";
    setIsFetchingOg(true);
    try {
      const resp = await fetch(
        `https://noembed.com/embed?url=${encodeURIComponent(cleanUrl)}`
      );
      if (resp.ok) {
        const data = await resp.json();
        videoTitle = data.title || "";
      }
    } catch {
      // 실패해도 진행
    }
    setIsFetchingOg(false);

    setAttachments((prev) => [
      ...prev,
      {
        type: "youtube",
        url: cleanUrl,
        fileName: videoTitle || `YouTube: ${videoId}`,
        fileSize: 0,
        mimeType: "video/youtube",
        ogTitle: videoTitle || undefined,
        ogImage: thumbnail,
        youtubeVideoId: videoId,
      },
    ]);

    setYoutubeUrl("");
    setShowYoutubePopup(false);
  };

  // HTML에서 메타데이터 추출 (title, description, og:image)
  const extractHtmlMeta = (html: string) => {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(html, "text/html");

      const title =
        doc.querySelector("title")?.textContent?.trim() || "";
      const description =
        doc
          .querySelector('meta[property="og:description"]')
          ?.getAttribute("content") ||
        doc
          .querySelector('meta[name="description"]')
          ?.getAttribute("content") ||
        "";
      const ogImage =
        doc
          .querySelector('meta[property="og:image"]')
          ?.getAttribute("content") ||
        "";

      return { title, description, ogImage };
    } catch {
      return { title: "", description: "", ogImage: "" };
    }
  };

  // HTML 임베드 첨부 추가
  const handleAddHtmlEmbed = async (
    embedType: "code" | "url",
    content: string
  ) => {
    const isCode = embedType === "code";
    const size = new Blob([content]).size;

    if (isCode) {
      const meta = extractHtmlMeta(content);
      setAttachments((prev) => [
        ...prev,
        {
          type: "htmlEmbed",
          embedType,
          htmlContent: content,
          url: "",
          fileName: meta.title || t("compose.htmlEmbed"),
          fileSize: size,
          mimeType: "text/html",
          ogTitle: meta.title || undefined,
          ogDescription: meta.description || undefined,
          ogImage: meta.ogImage || undefined,
        },
      ]);
    } else {
      // URL 타입: OG 메타데이터 가져오기
      setIsFetchingOg(true);
      try {
        const ogData = await PostAPI.RPostOgMeta({
          query: { url: content },
        });
        setAttachments((prev) => [
          ...prev,
          {
            type: "htmlEmbed",
            embedType,
            url: content,
            fileName: ogData.ogTitle || content,
            fileSize: 0,
            mimeType: "text/html",
            ogTitle: ogData.ogTitle || undefined,
            ogDescription: ogData.ogDescription || undefined,
            ogImage: ogData.ogImage || undefined,
          },
        ]);
      } catch {
        setAttachments((prev) => [
          ...prev,
          {
            type: "htmlEmbed",
            embedType,
            url: content,
            fileName: content,
            fileSize: 0,
            mimeType: "text/html",
          },
        ]);
      }
      setIsFetchingOg(false);
    }

    setShowHtmlEmbedPopup(false);
  };

  /**
   * @param next 새 문서를 저장한 뒤 이것으로 다른 새 문서를 연다
   */
  const handleSubmit = async (visibility: TVisibility, next?: TDocStart) => {
    if (isLoading || loadFailed) return; // 불러온 문서 위에서만 저장한다(#2515)
    if (!title.trim()) {
      alert(t("compose.titleRequired"));
      return;
    }
    if (!isSource && !content.trim()) {
      alert(t("compose.contentRequired"));
      return;
    }
    if (useSpecificPermission && permissionRead.users.length === 0) {
      alert(t("compose.readersRequired"));
      return;
    }

    setSubmitting(next ? "opening" : visibility);

    try {
      const postPermissionRead = useSpecificPermission ? permissionRead : undefined;
      const asDraft =
        visibility === "keep" ? isDraft : visibility === "private";
      const packed = isSource ? await modes.pack(title.trim()) : null;
      if (isSource && !packed) {
        alert(i18n.t(`editor:${modes.unreadable}`));
        return;
      }
      const body = packed
        ? { content: packed.content, attachments: [...attachments, packed.file], docSource: packed.docSource }
        : { content: content.trim(), attachments };

      if (isEditMode && postId) {
        const saved = await editGuard.update(PostAPI.UPost, postId, {
          title: title.trim(),
          ...body,
          permissionRead: useSpecificPermission ? permissionRead : null,
          isDraft: asDraft,
        });
        if (!saved) return;
        packed?.commit();
        if (boardId && saved.clean) removeEditorDraft(textDraftKey);
        if (!modes.unsavedMode()) sourceDraft.saved();
        setIsDraft(asDraft);
        if (visibility === "public") {
          alert(t("compose.published"));
          goView(postId);
        } else if (visibility === "private") {
          alert(t("compose.unpublished"));
        } else {
          setSavedAt(new Date());
        }
      } else {
        const sent = editGuard.snapshot();
        const { post } = await PostAPI.CPost({
          data: {
            board: boardId!,
            title: title.trim(),
            ...body,
            permissionRead: postPermissionRead,
            isDraft: asDraft,
          },
        });
        if (boardId) {
          removeEditorDraft(textDraftKey);
        }
        packed?.commit();
        sourceDraft.saved();
        setIsDraft(asDraft);
        if (asDraft && !next && onCreated) editGuard.adopt(post._id, sent, post.revision);
        else editGuard.markCreated();
        if (next) {
          startNew(next);
        } else if (asDraft) {
          setSavedAt(new Date());
          goEdit(post._id);
        } else {
          alert(t("compose.published"));
          goView(post._id);
        }
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSubmitting(null);
    }
  };

  const startNew = (start: TDocStart) => {
    if (onStartNew) onStartNew(start);
    else navigate(`/boards/${boardId}/create`, { state: start });
  };

  /** 연 파일로 새 문서를 시작한다. 아직 저장하지 않은 문서는 먼저 저장한다. */
  const openAsNew = async (start: TDocStart) => {
    if (!isEditMode) await handleSubmit("keep", start);
    else if (editGuard.confirmLeave()) startNew(start);
  };

  /** 지금 문서의 내용을 연 파일의 것으로 바꾼다 */
  const replaceWith = async ({ mode, content: next }: TOpenedStart, name: string) => {
    if (!title.trim()) setTitle(name);
    if (isSourceMode(mode)) {
      await modes.replace(mode, next);
      return;
    }
    editGuard.markContentEdited();
    setContent(next as string);
    await modes.show("document");
  };

  /** 저장된 문서는 그대로 두고 새 문서로 연다. 아직 저장하지 않은 문서는 그 자리에서 바꾼다. */
  const switchMode = async (next: TEditorMode, given?: string) => {
    if (isEditMode && given !== undefined && !editGuard.confirmLeave()) return;
    const text = given && (await draftFor(next, given));
    if (isEditMode && text !== undefined) {
      startNew({ importedMode: next, importedMarkdown: text, importedTitle: text ? title : "" });
      return;
    }
    if (next === "document" && text !== undefined) setContent(text);
    await modes.show(next, text);
  };

  const fileTools = useDocFileTools({
    mode: modes.mode,
    saved: isEditMode,
    readText: isSource ? modes.readText : async () => content.trim(),
    canReturn: (next) => !isEditMode && (isSourceMode(next) ? modes.canReturn(next) : !!content.trim()),
    onSwitch: switchMode,
    onReplace: replaceWith,
    onOpenNew: isEditMode || onStartNew ? openAsNew : undefined,
    onAttach: () => fileInputRef.current?.click(),
  });
  const save = () => {
    if (!isSubmitting) void handleSubmit("keep");
  };
  useSaveKey(save);
  const ribbonHost = {
    title,
    onSave: save,
    file: fileTools.tools,
    design: docLook.worn && <LookButton worn={docLook.worn} open={docLook.open} onClick={docLook.toggle} />,
  };

  const handleAddUser = (userJson: string) => {
    const parsed: TMemberUser = JSON.parse(userJson);
    setPermissionRead((prev) => ({
      ...prev,
      users: _.uniqBy([...prev.users, parsed], (u) => u.userId),
    }));
  };

  const handleRemoveUser = (userId: string) => {
    setPermissionRead((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.userId !== userId),
    }));
  };

  const getUserOptions = () => {
    const existingIds = new Set(permissionRead.users.map((u) => u.userId));
    const canTarget = postTargetCheck(board); // 보드 멤버만(#2668, 서버와 같은 규칙)
    return userList
      .filter((u: any) => !existingIds.has(u.userId) && isSelectableUser(u) && canTarget(u))
      .map((u: any) => ({
        text: `${u.userName}(${u.userId})`,
        value: JSON.stringify({
          user: u._id,
          userId: u.userId,
          userName: u.userName,
        }),
      }));
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)}KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
  };

  /** 저장이 끝나면 다른 화면이 열리는 새 문서는, 그사이 고친 것이 사라지지 않게 저장하는 동안 잠근다. */
  const staysHere = onCreated && (submitting === "keep" || submitting === "private");
  const lock = isSubmitting && !isEditMode && !staysHere ? { inert: "" } : {};

  /** 아직 고친 것이 없으니 묻지 않고 나간다 */
  const leaveUntouched = () => {
    editGuard.markCreated();
    goDocsList();
  };

  if (loadFailed) {
    return (
      <div className={isSplit || embedded ? splitStyle.docWrap : style.section}>
        <p>{t("compose.loadFailed")}</p>
        <button type="button" className={splitStyle.primaryBtn} onClick={() => { setLoadFailed(false); setIsLoading(true); }}>
          {t("compose.reload")}
        </button>
        <button type="button" className={splitStyle.secondaryBtn} onClick={leaveUntouched}>
          {t("compose.toList")}
        </button>
      </div>
    );
  }

  return (
    <>
      <div className={frame.frame}>
      <div
        className={
          isSplit ? splitStyle.doc : `${splitStyle.doc} ${splitStyle.docPage}`
        }
      >
        {/* 단독 화면(휴대폰)도 분할 화면과 같은 짜임을 쓴다: 저장 줄 · 제목 · 본문 · 붙이기 */}
        <div className={splitStyle.composeBar}>
          {!isSplit && (
            <button type="button" className={splitStyle.backBtn} aria-label={t("compose.crumb")} onClick={goDocsList}>
              <Svg type="chevronLeft" width="18px" height="18px" />
            </button>
          )}
          <span
            className={`${splitStyle.pill} ${
              isDraft ? splitStyle.pillDraft : splitStyle.pillPublic
            }`}
          >
            ● {isDraft ? t("compose.draft") : t("compose.public")}
          </span>
          <button
            type="button"
            className={splitStyle.textBtn}
            onClick={() => setShowPermissionPopup(true)}
          >
            {t("compose.target", {
              who: useSpecificPermission
                ? t("compose.targetCustom", { n: permissionRead.users.length })
                : t("compose.targetAll"),
            })}
          </button>
          <span className={splitStyle.composeBarSpacer} />
          <span className={splitStyle.savedAt} role="status">
            {submitting === "keep"
              ? i18n.t("boards:drive.file.saving")
              : savedAt && i18n.t("boards:drive.file.savedAt", { time: formatTimeWith(savedAt, { hour: "2-digit", minute: "2-digit", hour12: false }) })}
          </span>
          <button
            type="button"
            className={`${splitStyle.textBtn} ${splitStyle.composeCancel}`}
            onClick={goDocsList}
          >
            {t("compose.cancel")}
          </button>
          <button
            type="button"
            className={splitStyle.secondaryBtn}
            onClick={() => handleSubmit(isDraft ? "keep" : "private")}
            disabled={isSubmitting}
          >
            {isDraft ? t("compose.save") : t("compose.toDraft")}
          </button>
          <button
            type="button"
            className={splitStyle.primaryBtn}
            onClick={() => handleSubmit(isDraft ? "public" : "keep")}
            disabled={isSubmitting}
          >
            {submitting === "public" ? t("compose.processing") : isDraft ? t("compose.publish") : t("compose.save")}
          </button>
        </div>
        <div className={frame.head} {...lock}>
          <ModeIcon mode={modes.mode} />
          <input
            className={splitStyle.titleInput}
            placeholder={t("compose.untitled")}
            aria-label={t("compose.titleAria")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        {fileTools.layer}

        {sourceDraft.found && (
          <ModeDraftBanner draft={sourceDraft.found} onRestore={restoreSource} onDrop={sourceDraft.drop} />
        )}
        {modes.losing.length > 0 && <SourceLossDialog parts={modes.losing} onEdit={modes.acceptLoss} onClose={leaveUntouched} />}

        <RibbonHostProvider value={ribbonHost}>
        {modes.source && modes.opened && (
          <div className={frame.writing} {...lock}>
            <PostSourcePane key={modes.source} mode={modes.source} opened={modes.opened} editorRef={modes.editor} onEdit={modes.markEdited} openFile={modes.openFile} onClose={sourceDraft.onClose} />
          </div>
        )}
        {!isSource && <div className={frame.writing} {...lock}>
          <DocLookFrame
            look={docLook}
            content={content}
            onChange={(next) => {
              editGuard.markContentEdited();
              setContent(next);
            }}
          >
          <MarkdownEditor
            value={content}
            onChange={setContent}
            onUserEdit={editGuard.markContentEdited}
            placeholder={t("compose.bodyPlaceholder")}
            fill
            onImageUpload={handleEditorImageUpload}
            onFileDrop={(files) => {
              const dt = new DataTransfer();
              files.forEach((f) => dt.items.add(f));
              handleFileSelect(dt.files);
            }}
            draftKey={boardId ? textDraftKey : undefined}
            title={title}
            pageViewDefault
            onDraftRestore={(data) => {
              setContent(data.content);
              if (data.title) setTitle(data.title);
            }}
            searchMentionUsers={async (query: string) => {
              try {
                const { users } = await ChatAPI.RChatUsers({
                  query: {
                    q: query,
                    sid: currentSchool?.school,
                  },
                });
                return users?.slice(0, 8) || [];
              } catch {
                return [];
              }
            }}
            toolbarMoreItems={
              board?.boardMode === "alt" && altForms.length > 0
                ? [
                    {
                      icon: "copy",
                      label: t("compose.tokenCopy"),
                      onClick: () => setShowFieldCopy(true),
                    },
                  ]
                : undefined
            }
          />
          </DocLookFrame>
        </div>}
        </RibbonHostProvider>

        {/* 양식·필드 토큰 복사 */}
        {showFieldCopy && (
          <Popup
            title={t("compose.tokenCopy")}
            setState={setShowFieldCopy}
            closeBtn
            contentScroll
            style={{ maxWidth: "480px", width: "100%" }}
          >
            <div style={{ padding: "16px 20px", fontSize: "13px", lineHeight: 1.6 }}>
              <p style={{ marginBottom: "12px", color: "var(--text-color-2)", fontSize: "12px" }}>
                {t("compose.tokenHint")}
              </p>
              {copiedHint && (
                <div
                  style={{
                    marginBottom: "12px",
                    padding: "6px 10px",
                    background: "var(--status-info-bg, #e0f2fe)",
                    borderRadius: "6px",
                    fontSize: "12px",
                    color: "var(--text-color-1)",
                    wordBreak: "break-all",
                  }}
                >
                  <Trans t={t} i18nKey="compose.copied" values={{ token: copiedHint }} components={{ c: <code /> }} />
                </div>
              )}
              {altForms.map((form) => {
                const sheetToken = `{{#sheet ${form.title}}}`;
                const mergeFields = form.fields.filter(
                  (f) => f.type !== "content" && f.type !== "docResponse"
                );
                const dateField =
                  mergeFields.find((f) => f.type === "multiDate") ||
                  mergeFields.find((f) => f.type === "date");
                const periodField =
                  mergeFields.find(
                    (f) =>
                      ["select", "radio", "multiSelect", "time"].includes(
                        f.type
                      ) && /시간|교시|타임|period/i.test(f.label)
                  ) ||
                  mergeFields.find((f) =>
                    ["multiSelect", "time"].includes(f.type)
                  ) ||
                  mergeFields.find((f) =>
                    ["select", "radio"].includes(f.type)
                  );
                const sampleCellField =
                  mergeFields.find(
                    (f) =>
                      f !== dateField &&
                      f !== periodField &&
                      !["approval", "file"].includes(f.type)
                  ) || mergeFields[0];
                const timetableSnippet =
                  dateField && periodField
                    ? [
                        sheetToken,
                        "",
                        `{{#timetable date=${dateField.label} period=${periodField.label}}}`,
                        sampleCellField
                          ? `{{${sampleCellField.label}}}`
                          : "{{_respondentName}}",
                        "{{/timetable}}",
                      ].join("\n")
                    : null;
                return (
                  <div
                    key={form._id}
                    style={{
                      marginBottom: "12px",
                      padding: "10px 12px",
                      background: "var(--background-color-2)",
                      borderRadius: "6px",
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 600,
                        marginBottom: "8px",
                        fontSize: "12px",
                        color: "var(--text-color-2)",
                        cursor: "pointer",
                      }}
                      onClick={() => copyMergeToken(sheetToken)}
                      title={t("compose.sheetDecl")}
                    >
                      {sheetToken}
                    </div>
                    {timetableSnippet && (
                      <button
                        type="button"
                        onClick={() => copyMergeToken(timetableSnippet)}
                        style={{
                          marginBottom: "8px",
                          padding: "4px 10px",
                          fontSize: "12px",
                          cursor: "pointer",
                          border: "1px solid var(--border-color)",
                          borderRadius: "4px",
                          background: "var(--background-color-1)",
                          color: "var(--text-color-1)",
                        }}
                        title={t("compose.timetableTitle")}
                      >
                        {t("compose.timetable")}
                      </button>
                    )}
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "4px",
                      }}
                    >
                      {mergeFields.map((f) => {
                        const fieldToken = `{{${f.label}}}`;
                        return (
                          <span
                            key={f._id}
                            onClick={() => copyMergeToken(fieldToken)}
                            style={{
                              padding: "3px 10px",
                              background: "var(--background-color-1)",
                              border: "1px solid var(--border-color)",
                              borderRadius: "4px",
                              fontSize: "12px",
                              cursor: "pointer",
                              color: "var(--text-color-1)",
                            }}
                            title={t("compose.tokenCopyTitle", { token: fieldToken })}
                          >
                            {fieldToken}
                          </span>
                        );
                      })}
                      {mergeFields.length === 0 && (
                        <span style={{ fontSize: "12px", color: "var(--text-color-2)" }}>
                          {t("compose.noFields")}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </Popup>
        )}

        {/* 첨부 */}
        <div style={{ marginBottom: "8px" }}>

          {/* 첨부된 파일 리스트 */}
          {attachments.length > 0 && (
            <div className={surveyStyle.attachList}>
              {attachments.map((file, idx) => {
                const attachType = file.type || "file";
                const isImage =
                  attachType === "file" &&
                  file.mimeType?.startsWith("image/");
                const isLink = attachType === "link";
                const isYoutube = attachType === "youtube";
                const isHtmlEmbed = attachType === "htmlEmbed";

                // 썸네일 결정
                const ogImageOk =
                  (isYoutube || isLink || isHtmlEmbed) &&
                  file.ogImage &&
                  !brokenOgImages.has(idx);

                let thumbnailContent: React.ReactNode;
                if (ogImageOk) {
                  thumbnailContent = (
                    <img
                      src={file.ogImage}
                      alt=""
                      className={surveyStyle.attachItemThumb}
                      onError={() =>
                        setBrokenOgImages((prev) => new Set(prev).add(idx))
                      }
                    />
                  );
                } else if (isImage && file.key) {
                  const imageUrl =
                    previewUrls[file.key] ||
                    `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(file.key)}`;
                  thumbnailContent = (
                    <img
                      src={imageUrl}
                      alt={file.fileName}
                      className={surveyStyle.attachItemThumb}
                    />
                  );
                } else {
                  const iconType = isHtmlEmbed
                    ? "htmlEmbed"
                    : isYoutube
                    ? "youtube"
                    : isLink
                    ? "link"
                    : "paperclip";
                  thumbnailContent = (
                    <div className={surveyStyle.attachItemIconLarge}>
                      <Svg type={iconType} width="24px" height="24px" />
                    </div>
                  );
                }

                // 제목 및 메타 정보
                const displayTitle = isHtmlEmbed
                  ? file.ogTitle || file.fileName || t("compose.htmlEmbed")
                  : isLink
                  ? file.ogTitle || file.url
                  : isYoutube
                  ? file.ogTitle || file.fileName
                  : file.fileName;

                let displayMeta: string;
                if (isHtmlEmbed) {
                  if (file.ogDescription) {
                    displayMeta = file.ogDescription;
                  } else if (file.embedType === "code") {
                    displayMeta = t("compose.htmlCode", { size: formatFileSize(file.fileSize) });
                  } else {
                    displayMeta = file.url || "HTML URL";
                  }
                } else if (isLink) {
                  try {
                    displayMeta =
                      file.ogDescription || new URL(file.url).hostname;
                  } catch {
                    displayMeta = file.url;
                  }
                } else if (isYoutube) {
                  displayMeta = "YouTube";
                } else {
                  displayMeta = formatFileSize(file.fileSize);
                }

                return (
                  <div
                    key={`${file.url}-${idx}`}
                    className={surveyStyle.attachItem}
                  >
                    <div className={surveyStyle.attachItemThumbArea}>
                      {thumbnailContent}
                    </div>
                    <div className={surveyStyle.attachItemBody}>
                      <div className={surveyStyle.attachItemInfo}>
                        <span className={surveyStyle.attachItemTitle}>
                          {displayTitle}
                        </span>
                        <span className={surveyStyle.attachItemMeta}>
                          {displayMeta}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={surveyStyle.attachItemClose}
                      onClick={() => handleRemoveAttachment(idx)}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* 업로드 버튼 */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            style={{ display: "none" }}
            onChange={(e) => handleFileSelect(e.target.files)}
          />
          <div
            className={`${splitStyle.attachBar} ${
              isDragging ? splitStyle.attachBarDragging : ""
            }`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <DocsMenu
              label={t("compose.attach")}
              align="left"
              placement="up"
              triggerClassName={splitStyle.secondaryBtn}
              trigger={
                <>
                  <Svg type="upload" width="15px" height="15px" />
                  {isUploading ? t("compose.uploading") : t("compose.attach")}
                </>
              }
              items={[
                {
                  label: t("compose.uploadFile"),
                  icon: "upload",
                  onSelect: () =>
                    !isUploading && fileInputRef.current?.click(),
                },
                ...(driveAttach.open
                  ? [{ label: t("drive.attach.title"), icon: "folder", onSelect: driveAttach.open }]
                  : []),
                {
                  label: t("compose.link"),
                  icon: "link",
                  onSelect: () => setShowLinkPopup(true),
                },
                {
                  label: "YouTube",
                  icon: "youtube",
                  onSelect: () => setShowYoutubePopup(true),
                },
                {
                  label: t("compose.htmlInsert"),
                  icon: "htmlEmbed",
                  onSelect: () => setShowHtmlEmbedPopup(true),
                },
              ]}
            />
            <span className={splitStyle.attachHint}>
              {t("compose.dropHint")}
            </span>
            {driveAttach.layer}
          </div>
        </div>
      </div>
      </div>

      {showPermissionPopup && (
        <Popup
          setState={setShowPermissionPopup}
          title={t("compose.targetTitle")}
          closeBtn
          contentScroll
          style={{ maxWidth: "480px", width: "100%" }}
          footer={
            <Button
              type="ghost"
              onClick={() => setShowPermissionPopup(false)}
            >
              {t("compose.done")}
            </Button>
          }
        >
          <div style={{ padding: "16px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "8px",
              }}
            >
              <label style={{ fontSize: "14px", fontWeight: 500 }}>
                {t("compose.restrict")}
              </label>
              <ToggleSwitch
                defaultChecked={useSpecificPermission}
                onChange={(checked: boolean) => {
                  setUseSpecificPermission(checked);
                  if (!checked) {
                    setPermissionRead({
                      groups: { manager: false, teacher: false, student: false },
                      users: [],
                    });
                  }
                }}
              />
            </div>
            <p
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginBottom: useSpecificPermission ? "12px" : "0",
              }}
            >
              {useSpecificPermission
                ? t("compose.restrictOn")
                : t("compose.restrictOff")}
            </p>

            {useSpecificPermission && board && (
              <div
                style={{
                  padding: "12px",
                  border: "1px solid var(--border-color)",
                  borderRadius: "8px",
                  backgroundColor: "var(--background-color-2)",
                }}
              >
                <div>
                  <label
                    style={{
                      display: "block",
                      fontSize: "13px",
                      fontWeight: 500,
                      marginBottom: "6px",
                    }}
                  >
                    {t("compose.pickUsers")}
                  </label>
                  <Autofill
                    appearence="flat" inline
                    placeholder={t("compose.userSearch")}
                    options={getUserOptions()}
                    setState={(val: string) => handleAddUser(val)}
                    resetOnClick
                  />
                  {permissionRead.users.length > 0 && (
                    <div
                      style={{
                        marginTop: "8px",
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "8px",
                      }}
                    >
                      {permissionRead.users.map((u) => (
                        <div
                          key={u.userId}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "4px 10px",
                            backgroundColor: "var(--component-color)",
                            borderRadius: "16px",
                            fontSize: "13px",
                          }}
                        >
                          <span style={postTargetCheck(board)(u) ? undefined : { color: "var(--status-error)" }} title={postTargetCheck(board)(u) ? undefined : t("compose.notMember")}>{u.userName}({u.userId}){postTargetCheck(board)(u) ? "" : ` · ${t("compose.notMember")}`}</span>
                          <button
                            onClick={() => handleRemoveUser(u.userId)}
                            style={{
                              background: "none",
                              border: "none",
                              cursor: "pointer",
                              padding: "0",
                              fontSize: "14px",
                              color: "var(--text-color-2)",
                              lineHeight: 1,
                            }}
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </Popup>
      )}

      {showLinkPopup && (
        <Popup
          setState={setShowLinkPopup}
          title={t("compose.addLink")}
          closeBtn
          style={{ maxWidth: "480px", width: "100%" }}
          footer={
            <div style={{ display: "flex", gap: "8px" }}>
              <Button type="ghost" onClick={() => setShowLinkPopup(false)}>
                {t("compose.cancel")}
              </Button>
              <Button
                type="ghost"
                onClick={handleAddLink}
                disabled={!linkUrl.trim() || isFetchingOg}
              >
                {isFetchingOg ? t("compose.loading") : t("compose.add")}
              </Button>
            </div>
          }
        >
          <div style={{ padding: "20px" }}>
            <Input
              placeholder="https://example.com"
              value={linkUrl}
              onChange={(e: any) => setLinkUrl(e.target.value)}
              onKeyDown={(e: any) => {
                if (e.key === "Enter" && !isFetchingOg) handleAddLink();
              }}
              label="URL"
            />
            <p
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginTop: "8px",
              }}
            >
              {t("compose.linkHint")}
            </p>
          </div>
        </Popup>
      )}

      {showYoutubePopup && (
        <Popup
          setState={setShowYoutubePopup}
          title={t("compose.addYoutube")}
          closeBtn
          style={{ maxWidth: "480px", width: "100%" }}
          footer={
            <div style={{ display: "flex", gap: "8px" }}>
              <Button type="ghost" onClick={() => setShowYoutubePopup(false)}>
                {t("compose.cancel")}
              </Button>
              <Button
                type="ghost"
                onClick={handleAddYoutube}
                disabled={!youtubeUrl.trim() || isFetchingOg}
              >
                {isFetchingOg ? t("compose.loading") : t("compose.add")}
              </Button>
            </div>
          }
        >
          <div style={{ padding: "20px" }}>
            <Input
              placeholder="https://www.youtube.com/watch?v=..."
              value={youtubeUrl}
              onChange={(e: any) => setYoutubeUrl(e.target.value)}
              onKeyDown={(e: any) => {
                if (e.key === "Enter") handleAddYoutube();
              }}
              label="YouTube URL"
            />
            <p
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginTop: "8px",
              }}
            >
              {t("compose.youtubeHint")}
            </p>
          </div>
        </Popup>
      )}

      {showHtmlEmbedPopup && (
        <EmbedDialog
          onSubmit={handleAddHtmlEmbed}
          onClose={() => setShowHtmlEmbedPopup(false)}
        />
      )}
    </>
  );
};

export default PostCreate;
