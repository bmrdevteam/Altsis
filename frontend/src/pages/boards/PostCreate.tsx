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

import { useEffect, useRef, useState } from "react";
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
import EmbedDialog from "components/markdown/EmbedDialog";
import useRegisterAlterDocument from "hooks/useRegisterAlterDocument";
import useLeaveGuard, { LEAVE_MESSAGE } from "hooks/useLeaveGuard";
import { postConflictMessage, readPostConflict } from "utils/postConflict";

import { TBoard, TBoardMembers, TMemberUser } from "types/board";
import { TAltForm } from "types/altForm";
import { TPost, TPostAttachment } from "types/post";
import { getBoardDocsListPath } from "utils/boardCoursePath";
import Popup from "components/popup/Popup";
import surveyStyle from "./survey/survey.module.scss";
import splitStyle from "./altBoard/docsSplit.module.scss";
import DocsMenu from "./altBoard/DocsMenu";

export type PostCreateProps = {
  boardId?: string;
  postId?: string;
  embedded?: boolean;
  onBack?: () => void;
  /** 저장/공개 후 상세로 */
  onSaved?: (postId: string) => void;
  /** 신규 초안 생성 후 수정 모드로 */
  onCreated?: (postId: string) => void;
  importedMarkdown?: string;
  importedTitle?: string;
  /** "split": 문서 탭 새 디자인 — 왼쪽 목록 옆 본문 칸 */
  variant?: "page" | "split";
};

const PostCreate = ({
  boardId: boardIdProp,
  postId: postIdProp,
  embedded = false,
  onBack,
  onSaved,
  onCreated,
  importedMarkdown,
  importedTitle,
  variant = "page",
}: PostCreateProps = {}) => {
  const isSplit = variant === "split";
  const navigate = useAppNavigate();
  const location = useLocation();
  const params = useParams<{
    boardId: string;
    postId?: string;
  }>();
  const boardId = boardIdProp ?? params.boardId;
  const postId = postIdProp ?? params.postId;
  const { currentSchool } = useAuth();
  const { BoardAPI, PostAPI, UserAPI, ChatAPI, AltFormAPI } = useAPIv2();

  const [board, setBoard] = useState<TBoard | null>(null);
  const [altForms, setAltForms] = useState<TAltForm[]>([]);
  const [showFieldCopy, setShowFieldCopy] = useState(false);
  const [copiedHint, setCopiedHint] = useState<string | null>(null);

  const locationImport =
    !postId && !importedMarkdown
      ? (location.state as {
          importedMarkdown?: string;
          importedTitle?: string;
        } | null)
      : null;
  const importRef = useRef(
    !postId && (importedMarkdown || locationImport?.importedMarkdown)
      ? {
          importedMarkdown: (importedMarkdown ||
            locationImport?.importedMarkdown) as string,
          importedTitle: importedTitle || locationImport?.importedTitle || "",
        }
      : null
  );
  const [title, setTitle] = useState(importRef.current?.importedTitle || "");
  const [content, setContent] = useState(
    importRef.current?.importedMarkdown || ""
  );

  // 나가기 경고용: 본문을 사용자(또는 Alter)가 고쳤는지. 불러오기·변환으로 바뀐 것은 세지 않는다.
  const contentEditedRef = useRef(false);
  const markContentEdited = () => {
    contentEditedRef.current = true;
  };
  // 동시 수정 감지용: 편집을 시작할 때의 revision
  const baseRevisionRef = useRef(0);

  useRegisterAlterDocument({
    enabled: !!boardId,
    label: board?.name ? `${board.name} · 문서` : "문서 작성",
    boardId,
    boardName: board?.name,
    getDocument: () => ({ title, content }),
    setTitle,
    setContent: (next: string) => {
      markContentEdited();
      setContent(next);
    },
  });

  // 읽기 권한: 특정 대상만 설정 여부
  const [useSpecificPermission, setUseSpecificPermission] = useState(false);
  const [permissionRead, setPermissionRead] = useState<TBoardMembers>({
    groups: { manager: true, teacher: true, student: true },
    users: [],
  });

  const [userList, setUserList] = useState<any[]>([]);
  const [showPermissionPopup, setShowPermissionPopup] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  /** 비공개(true) / 공개(false). 신규는 비공개 */
  const [isDraft, setIsDraft] = useState(!postId);

  // 첨부파일
  const [attachments, setAttachments] = useState<TPostAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composeBarRef = useRef<HTMLDivElement>(null);

  // 아래 고정 줄이 화면 맨 아래에 붙도록: 바깥 스크롤 칸의 아래 여백만큼 내린다
  // (여백 위에 붙으면 그 아래로 본문이 비쳐 보임)
  useEffect(() => {
    const bar = composeBarRef.current;
    if (!bar || !bar.parentElement) return;
    const place = () => {
      let el = bar.parentElement;
      while (el) {
        const { overflowY } = getComputedStyle(el);
        if (
          /(auto|scroll)/.test(overflowY) &&
          el.scrollHeight > el.clientHeight
        )
          break;
        el = el.parentElement;
      }
      const pad = el ? parseFloat(getComputedStyle(el).paddingBottom) : 0;
      bar.style.bottom = `${-(pad || 0)}px`;
    };
    place();
    // 글이 길어져 스크롤이 생기면 다시 잰다
    const ro = new ResizeObserver(place);
    ro.observe(bar.parentElement);
    return () => ro.disconnect();
  }, [isSplit]);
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

  // 제목·첨부·읽기 권한은 불러온 직후 값과 비교한다(본문은 contentEditedRef).
  const metaSnapshot = () =>
    JSON.stringify({
      title,
      attachments: attachments.map((a) => a.key || a.url),
      useSpecificPermission,
      permissionRead,
    });
  const baselineRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isLoading && baselineRef.current === null) {
      baselineRef.current = metaSnapshot();
    }
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const savedRef = useRef(false);
  // 같은 화면에서 다른 글로 바뀌면 기준을 새로 잡는다
  useEffect(() => {
    savedRef.current = false;
    contentEditedRef.current = false;
    baselineRef.current = null;
  }, [postId]);
  const isDirty = () => {
    if (isLoading || savedRef.current) return false;
    if (!isEditMode) {
      // 새 글: 쓴 것이 하나라도 있으면
      return !!(title.trim() || content.trim() || attachments.length);
    }
    return (
      contentEditedRef.current ||
      (baselineRef.current !== null && metaSnapshot() !== baselineRef.current)
    );
  };
  useLeaveGuard(isDirty, !isLoading);

  const goDocsList = () => {
    if (onBack) {
      // 화면 안에 끼워 쓸 때는 주소가 바뀌지 않으므로 여기서 묻는다.
      if (isDirty() && !window.confirm(LEAVE_MESSAGE)) return;
      onBack();
      return;
    }
    navigate(
      board
        ? getBoardDocsListPath(board)
        : `/boards/${boardId}#문서`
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
      onCreated(id);
      return;
    }
    navigate(`/boards/${boardId}/edit/${id}`, { replace: true });
  };

  // 문서 탭 마크다운 가져오기: 초안 덮어쓰기 방지 + location state 정리
  useEffect(() => {
    if (embedded) return;
    if (!importRef.current || !boardId) return;
    localStorage.removeItem(`editor-draft-${boardId}-new`);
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
            baseRevisionRef.current = post.revision ?? 0;
            setTitle(post.title);
            setIsDraft(!!post.isDraft);
            // S3 서명 URL → 만료되지 않는 리다이렉트 URL로 변환
            const fixedContent = post.content.replace(
              /https?:\/\/[^/\s)]*\.s3\.[^/\s)]*\.amazonaws\.com\/([^?\s)]+\/posts\/[^?\s)]+)\?[^\s)]*/g,
              (_match: string, key: string) =>
                `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(key)}`
            );
            setContent(fixedContent);

            // 첨부파일 로드 + 이미지 미리보기 URL 설정
            if (post.attachments && post.attachments.length > 0) {
              setAttachments(post.attachments);
              // 이미지 미리보기용 리다이렉트 URL 생성
              const imageUrls: Record<string, string> = {};
              post.attachments.forEach((file) => {
                if (file.key && file.mimeType?.startsWith("image/")) {
                  imageUrls[file.key] = `${process.env.REACT_APP_SERVER_URL}/api/posts/file/view?key=${encodeURIComponent(file.key)}`;
                }
              });
              setPreviewUrls(imageUrls);
            }

            // 새 구조: permissionRead
            if (post.permissionRead?.groups) {
              setUseSpecificPermission(true);
              setPermissionRead(post.permissionRead);
            }
            // 레거시 폴백: targetAudience → permissionRead 변환
            else if (
              post.targetAudience?.type &&
              post.targetAudience.type !== "all"
            ) {
              setUseSpecificPermission(true);
              const ta = post.targetAudience;
              if (ta.type === "custom" && ta.users) {
                setPermissionRead({
                  groups: { manager: false, teacher: false, student: false },
                  users: ta.users.map((u) => ({
                    user: u.user,
                    userId: u.userId,
                    userName: u.userName,
                  })),
                });
              } else {
                setPermissionRead({
                  groups: {
                    manager: ta.type === "manager",
                    teacher: ta.type === "teacher",
                    student: ta.type === "student",
                  },
                  users: [],
                });
              }
            } else {
              // 전체 공개
              setUseSpecificPermission(false);
              setPermissionRead({
                groups: { manager: false, teacher: false, student: false },
                users: [],
              });
            }
          } else {
            // 신규 작성: 전체 멤버 대상 (기본값)
            setPermissionRead({
              groups: { manager: false, teacher: false, student: false },
              users: [],
            });
          }

          setIsLoading(false);
        })
        .catch((err) => {
          ALERT_ERROR(err);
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
      alert("클립보드 복사에 실패했습니다.");
    }
  };

  // 첨부파일 업로드
  const handleFileSelect = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setIsUploading(true);

    for (let i = 0; i < files.length; i++) {
      const file = files[i];

      if (file.size > 20 * 1024 * 1024) {
        alert(`${file.name}: 파일 크기는 20MB 이하여야 합니다.`);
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
      alert("올바른 URL을 입력해주세요.");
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
      alert("올바른 YouTube URL을 입력해주세요.");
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
          fileName: meta.title || "HTML 임베드",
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
   * @param visibility keep=현재 유지 저장, private=비공개, public=공개
   */
  const handleSubmit = async (visibility: "keep" | "private" | "public") => {
    if (!title.trim()) {
      alert("제목을 입력해주세요.");
      return;
    }
    if (!content.trim()) {
      alert("내용을 입력해주세요.");
      return;
    }
    if (useSpecificPermission && permissionRead.users.length === 0) {
      alert("읽기 권한 대상을 한 명 이상 선택해주세요.");
      return;
    }

    setIsSubmitting(true);

    try {
      const postPermissionRead = useSpecificPermission ? permissionRead : undefined;
      const asDraft =
        visibility === "keep" ? isDraft : visibility === "private";

      if (isEditMode && postId) {
        const data = {
          title: title.trim(),
          content: content.trim(),
          attachments,
          permissionRead: useSpecificPermission ? permissionRead : null,
          isDraft: asDraft,
          baseRevision: baseRevisionRef.current,
        };
        let saved;
        try {
          saved = await PostAPI.UPost({ params: { _id: postId }, data });
        } catch (err) {
          const conflict = readPostConflict(err);
          if (!conflict) throw err;
          if (!window.confirm(postConflictMessage(conflict))) return;
          saved = await PostAPI.UPost({
            params: { _id: postId },
            data: { ...data, force: true },
          });
        }
        baseRevisionRef.current =
          saved?.post?.revision ?? baseRevisionRef.current;
        // 저장한 내용이 새 기준
        contentEditedRef.current = false;
        baselineRef.current = metaSnapshot();
        if (boardId) {
          localStorage.removeItem(`editor-draft-${boardId}-${postId || "new"}`);
        }
        setIsDraft(asDraft);
        if (visibility === "public") {
          alert("공개되었습니다.");
          goView(postId);
        } else if (visibility === "private") {
          alert("비공개로 전환되었습니다.");
        } else {
          alert("저장되었습니다.");
        }
      } else {
        const { post } = await PostAPI.CPost({
          data: {
            board: boardId!,
            title: title.trim(),
            content: content.trim(),
            attachments,
            permissionRead: postPermissionRead,
            isDraft: asDraft,
          },
        });
        if (boardId) {
          localStorage.removeItem(`editor-draft-${boardId}-new`);
        }
        // 저장했으니 편집 화면으로 옮길 때 묻지 않는다
        savedRef.current = true;
        setIsDraft(asDraft);
        if (asDraft) {
          alert("저장되었습니다.");
          goEdit(post._id);
        } else {
          alert("공개되었습니다.");
          goView(post._id);
        }
      }
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSubmitting(false);
    }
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
    return userList
      .filter((u: any) => !existingIds.has(u.userId) && isSelectableUser(u))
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

  return (
    <>
      <div className={isSplit ? splitStyle.doc : style.section}>
        {isSplit ? (
          <input
            className={splitStyle.titleInput}
            placeholder="제목 없음"
            aria-label="제목"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        ) : (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginBottom: "24px",
              }}
            >
              <div
                style={{
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                }}
                onClick={goDocsList}
              >
                <Svg type="chevronLeft" width="24px" height="24px" />
              </div>
              <div className={style.title} style={{ margin: 0 }}>
                {board?.name} - {isEditMode ? "글 수정" : "글 작성"}
              </div>
            </div>

            <div
              style={{
                marginBottom: "16px",
                display: "flex",
                alignItems: "flex-end",
                gap: "8px",
              }}
            >
              <div style={{ flex: 1 }}>
                <label
                  style={{
                    display: "block",
                    marginBottom: "8px",
                    fontSize: "14px",
                    fontWeight: 500,
                  }}
                >
                  제목
                </label>
                <Input
                  placeholder="제목을 입력하세요"
                  value={title}
                  onChange={(e: any) => setTitle(e.target.value)}
                />
              </div>
              <button
                type="button"
                onClick={() => setShowPermissionPopup(true)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "8px 12px",
                  border: "1px solid var(--border-color)",
                  borderRadius: "8px",
                  background: useSpecificPermission
                    ? "var(--status-info-bg)"
                    : "var(--background-color-2)",
                  cursor: "pointer",
                  fontSize: "14px",
                  color: "var(--accent-1)",
                  whiteSpace: "nowrap",
                  height: "38px",
                }}
                title="대상 설정"
              >
                <Svg type="users" width="18px" height="18px" />
                <span>대상</span>
                {useSpecificPermission && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: "20px",
                      height: "20px",
                      padding: "0 6px",
                      borderRadius: "10px",
                      backgroundColor: "var(--btn-color-1)",
                      color: "#fff",
                      fontSize: "11px",
                      fontWeight: 600,
                    }}
                  >
                    {permissionRead.users.length}
                  </span>
                )}
              </button>
            </div>
          </>
        )}

        <div style={{ marginBottom: isSplit ? "16px" : "24px" }}>
          {!isSplit && (
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontSize: "14px",
                fontWeight: 500,
              }}
            >
              내용
            </label>
          )}
          <MarkdownEditor
            value={content}
            onChange={setContent}
            onUserEdit={markContentEdited}
            placeholder="마크다운 형식으로 작성할 수 있습니다."
            minHeight="400px"
            onImageUpload={handleEditorImageUpload}
            onFileDrop={(files) => {
              const dt = new DataTransfer();
              files.forEach((f) => dt.items.add(f));
              handleFileSelect(dt.files);
            }}
            draftKey={boardId ? `${boardId}-${postId || "new"}` : undefined}
            title={title}
            onDraftRestore={(data) => {
              if (importRef.current) return;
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
                      label: "양식·필드 복사",
                      onClick: () => setShowFieldCopy(true),
                    },
                  ]
                : undefined
            }
          />
        </div>

        {/* 양식·필드 토큰 복사 */}
        {showFieldCopy && (
          <Popup
            title="양식·필드 복사"
            setState={setShowFieldCopy}
            closeBtn
            contentScroll
            style={{ maxWidth: "480px", width: "100%" }}
          >
            <div style={{ padding: "16px 20px", fontSize: "13px", lineHeight: 1.6 }}>
              <p style={{ marginBottom: "12px", color: "var(--text-color-2)", fontSize: "12px" }}>
                클릭하면 클립보드에 복사됩니다. 문법 설명은 매뉴얼을 참고하세요.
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
                  복사됨: <code>{copiedHint}</code>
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
                      title="시트 선언 복사"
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
                        title="주간 시간표 템플릿 복사"
                      >
                        시간표 템플릿 복사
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
                            title={`${fieldToken} 복사`}
                          >
                            {fieldToken}
                          </span>
                        );
                      })}
                      {mergeFields.length === 0 && (
                        <span style={{ fontSize: "12px", color: "var(--text-color-2)" }}>
                          복사할 데이터 필드가 없습니다.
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
        <div style={{ marginBottom: isSplit ? "8px" : "24px" }}>
          {!isSplit && (
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontSize: "14px",
                fontWeight: 500,
              }}
            >
              첨부
            </label>
          )}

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
                  ? file.ogTitle || file.fileName || "HTML 임베드"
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
                    displayMeta = `HTML 코드 (${formatFileSize(file.fileSize)})`;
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
          {isSplit ? (
            <div
              className={`${splitStyle.attachBar} ${
                isDragging ? splitStyle.attachBarDragging : ""
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <DocsMenu
                label="붙이기"
                align="left"
                placement="up"
                triggerClassName={splitStyle.secondaryBtn}
                trigger={
                  <>
                    <Svg type="upload" width="15px" height="15px" />
                    {isUploading ? "올리는 중..." : "붙이기"}
                  </>
                }
                items={[
                  {
                    label: "파일 올리기",
                    icon: "upload",
                    onSelect: () =>
                      !isUploading && fileInputRef.current?.click(),
                  },
                  {
                    label: "링크",
                    icon: "link",
                    onSelect: () => setShowLinkPopup(true),
                  },
                  {
                    label: "YouTube",
                    icon: "youtube",
                    onSelect: () => setShowYoutubePopup(true),
                  },
                  {
                    label: "HTML 삽입",
                    icon: "htmlEmbed",
                    onSelect: () => setShowHtmlEmbedPopup(true),
                  },
                ]}
              />
              <span className={splitStyle.attachHint}>
                파일을 여기로 끌어다 놓아도 돼요
              </span>
            </div>
          ) : (
            <div
              className={`${surveyStyle.attachCardGrid} ${
                isDragging ? surveyStyle.attachCardGridDragging : ""
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <button
                type="button"
                className={surveyStyle.attachCard}
                onClick={() => !isUploading && fileInputRef.current?.click()}
                disabled={isUploading}
              >
                <Svg type="upload" width="24px" height="24px" />
                <span>{isUploading ? "업로드 중..." : "업로드"}</span>
              </button>
              <button
                type="button"
                className={surveyStyle.attachCard}
                onClick={() => setShowLinkPopup(true)}
              >
                <Svg type="link" width="24px" height="24px" />
                <span>링크 추가</span>
              </button>
              <button
                type="button"
                className={surveyStyle.attachCard}
                onClick={() => setShowYoutubePopup(true)}
              >
                <Svg type="youtube" width="24px" height="24px" />
                <span>YouTube</span>
              </button>
              <button
                type="button"
                className={surveyStyle.attachCard}
                onClick={() => setShowHtmlEmbedPopup(true)}
              >
                <Svg type="htmlEmbed" width="24px" height="24px" />
                <span>HTML 삽입</span>
              </button>
            </div>
          )}
        </div>

        {isSplit ? (
          <div className={splitStyle.composeBar} ref={composeBarRef}>
            <span
              className={`${splitStyle.pill} ${
                isDraft ? splitStyle.pillDraft : splitStyle.pillPublic
              }`}
            >
              ● {isDraft ? "비공개" : "공개"}
            </span>
            <button
              type="button"
              className={splitStyle.textBtn}
              onClick={() => setShowPermissionPopup(true)}
            >
              대상:{" "}
              {useSpecificPermission
                ? `지정 ${permissionRead.users.length}명`
                : "보드 전체"}{" "}
              ›
            </button>
            <span className={splitStyle.composeBarSpacer} />
            <button
              type="button"
              className={splitStyle.textBtn}
              onClick={goDocsList}
            >
              취소
            </button>
            <button
              type="button"
              className={splitStyle.secondaryBtn}
              onClick={() => handleSubmit(isDraft ? "keep" : "private")}
              disabled={isSubmitting}
            >
              {isDraft ? "비공개로 저장" : "비공개로 바꾸고 저장"}
            </button>
            <button
              type="button"
              className={splitStyle.primaryBtn}
              onClick={() => handleSubmit(isDraft ? "public" : "keep")}
              disabled={isSubmitting}
            >
              {isSubmitting ? "처리 중..." : isDraft ? "공개하기" : "저장"}
            </button>
          </div>
        ) : (
          <div style={{ display: "flex", gap: "12px", alignItems: "center" }}>
            <span
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: isDraft
                  ? "var(--status-warning)"
                  : "var(--status-success)",
                marginRight: "auto",
              }}
            >
              {isDraft ? "비공개" : "공개"}
            </span>
            <Button type="ghost" onClick={goDocsList}>
              취소
            </Button>
            <Button
              type="ghost"
              onClick={() => handleSubmit("keep")}
              disabled={isSubmitting}
            >
              {isSubmitting ? "처리 중..." : "저장"}
            </Button>
            {isDraft ? (
              <Button
                type="ghost"
                onClick={() => handleSubmit("public")}
                disabled={isSubmitting}
                style={{ color: "var(--status-success)" }}
              >
                {isSubmitting ? "처리 중..." : "공개"}
              </Button>
            ) : (
              <Button
                type="ghost"
                onClick={() => handleSubmit("private")}
                disabled={isSubmitting}
              >
                {isSubmitting ? "처리 중..." : "비공개"}
              </Button>
            )}
          </div>
        )}
      </div>

      {showPermissionPopup && (
        <Popup
          setState={setShowPermissionPopup}
          title="대상"
          closeBtn
          contentScroll
          style={{ maxWidth: "480px", width: "100%" }}
          footer={
            <Button
              type="ghost"
              onClick={() => setShowPermissionPopup(false)}
            >
              완료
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
                읽기 권한 지정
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
                ? "선택한 대상만 이 게시글을 볼 수 있으며 알림을 받습니다."
                : "보드 멤버 전체가 이 게시글을 볼 수 있으며 알림을 받습니다."}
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
                    대상 사용자 지정
                  </label>
                  <Autofill
                    appearence="flat"
                    placeholder="이름 또는 아이디로 검색"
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
                          <span>
                            {u.userName}({u.userId})
                          </span>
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
          title="링크 추가"
          closeBtn
          style={{ maxWidth: "480px", width: "100%" }}
          footer={
            <div style={{ display: "flex", gap: "8px" }}>
              <Button type="ghost" onClick={() => setShowLinkPopup(false)}>
                취소
              </Button>
              <Button
                type="ghost"
                onClick={handleAddLink}
                disabled={!linkUrl.trim() || isFetchingOg}
              >
                {isFetchingOg ? "불러오는 중..." : "추가"}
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
              웹 페이지의 제목과 설명이 자동으로 가져와집니다.
            </p>
          </div>
        </Popup>
      )}

      {showYoutubePopup && (
        <Popup
          setState={setShowYoutubePopup}
          title="YouTube 추가"
          closeBtn
          style={{ maxWidth: "480px", width: "100%" }}
          footer={
            <div style={{ display: "flex", gap: "8px" }}>
              <Button type="ghost" onClick={() => setShowYoutubePopup(false)}>
                취소
              </Button>
              <Button
                type="ghost"
                onClick={handleAddYoutube}
                disabled={!youtubeUrl.trim() || isFetchingOg}
              >
                {isFetchingOg ? "불러오는 중..." : "추가"}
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
              YouTube 영상 URL을 입력하세요. (일반 영상, Shorts 지원)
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
