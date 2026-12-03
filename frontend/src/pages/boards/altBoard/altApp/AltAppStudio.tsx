import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import Button from "components/button/Button";
import Input from "components/input/Input";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import areaStyle from "components/textarea/textarea.module.scss";
import { altAppClient } from "./altAppClient";
import AltAppFrame from "./AltAppFrame";
import AppShare from "./AppShare";
import { applyAppChrome, readAppChrome, TBmrAccent, TBmrTheme } from "./bmrUi";
import { diffHtmlSelectors } from "./previewDiff";
import { BUILD_ANSWER, CUSTOM_ANSWER, choiceView } from "./planInterview";
import { parseAppPolicy } from "./appPolicy";
import { formatDotDate } from "../activityFace";
import { ActivityGlyph } from "../activityGlyph";
import { useDismiss } from "./useDismiss";
import style from "./appStudio.module.scss";

type Field = { key: string; label?: string; type?: string };
type Collection = { name: string; label?: string; fields?: Field[] };
type Submission = {
  _id: string;
  collection: string;
  createdByName?: string;
  createdAt?: string;
  data: Record<string, unknown>;
};
type Version = { revision: number; summary?: string; publishedAt?: string };
type ChatLine = { role: "user" | "assistant"; text: string; revision?: number; at?: string };
type Finding = { rule: string; line: number; message: string; fix: string };
type CheckView = { errors: Finding[]; warnings: Finding[] };
type PlanField = { key: string; label?: string; type?: string; required?: boolean };
type PlanCollection = { name: string; label?: string; fields?: PlanField[] };
type AppPlan = {
  id: string;
  title: string;
  purpose: string;
  audience: string;
  screens: { name: string; summary: string }[];
  collections: PlanCollection[];
  capabilities: string[];
  policyTemplate: string;
  interactions: string[];
};
type Understanding = {
  title: string;
  purpose: string;
  audience: string;
  records: string;
  screens: string;
  permissions: string;
  fields?: string[];
  focus?: string;
};
type Interview = {
  message?: string;
  question?: string | null;
  options?: string[];
  multi?: boolean;
  readyToBuild?: boolean;
};
const emptyUnderstanding = (): Understanding => ({
  title: "",
  purpose: "",
  audience: "",
  records: "",
  screens: "",
  permissions: "",
});

const emptyCheck = (): CheckView => ({ errors: [], warnings: [] });

function asFindings(list: unknown): Finding[] {
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    const row = item as { rule?: unknown; line?: unknown; message?: unknown; fix?: unknown };
    return {
      rule: String(row?.rule || ""),
      line: Number(row?.line) || 0,
      message: String(row?.message || ""),
      fix: String(row?.fix || ""),
    };
  }).filter((item) => item.rule && item.message);
}

function asCheck(source: unknown): CheckView {
  const check = source as { errors?: unknown; warnings?: unknown } | null;
  return { errors: asFindings(check?.errors), warnings: asFindings(check?.warnings) };
}

type Props = {
  formId: string;
  user?: { _id?: string; userId?: string; userName?: string } | null;
  onBack: () => void;
};

const messageOf = (error: unknown, fallback: string) =>
  (error as { response?: { data?: { message?: string } } })?.response?.data?.message || fallback;

const FALLBACK_SUGGESTIONS = [
  "글자를 더 크게 해 줘",
  "버튼을 더 잘 보이게 해 줘",
  "휴대폰에서도 한 화면에 들어오게 해 줘",
];
const EDIT_GREETING = "이 앱을 어떻게 고칠까요? 아래 예시를 누르거나 고치고 싶은 점을 적어 주세요.";

const studioJobs = new Map<string, Promise<any>>();
const NO_HIGHLIGHT: string[] = [];
const PREVIEW_NOTE_KEY = "altsis-app-preview-notice";
const PROGRESS = ["요청 확인", "화면 작성", "미리보기 반영"];
const THEME_CHOICES: { id: TBmrTheme; label: string }[] = [
  { id: "bmr", label: "기본" },
  { id: "soft", label: "부드럽게" },
  { id: "calm", label: "차분하게" },
];
const ACCENT_CHOICES: { id: TBmrAccent; label: string; color: string }[] = [
  { id: "yellow", label: "노랑", color: "#ffdc1a" },
  { id: "cyan", label: "하늘", color: "#0abbee" },
  { id: "coral", label: "산호", color: "#ff614a" },
  { id: "green", label: "초록", color: "#02c245" },
  { id: "purple", label: "보라", color: "#7e65c1" },
];

const AltAppStudio = ({ formId, user, onBack }: Props) => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const [bundle, setBundle] = useState<any>(null);
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<"preview" | "submissions" | "settings" | "plan">("preview");
  const [device, setDevice] = useState<"phone" | "tablet" | "desktop">("desktop");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [whoCanSubmit, setWhoCanSubmit] = useState("members");
  const [whoCanSee, setWhoCanSee] = useState("own");
  const [receiving, setReceiving] = useState("open");
  const [model, setModel] = useState("");
  const [advanced, setAdvanced] = useState(false);
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>(FALLBACK_SUGGESTIONS);
  const [shareOpen, setShareOpen] = useState(false);
  const [previousHtml, setPreviousHtml] = useState("");
  const [compare, setCompare] = useState(false);
  const [highlightSelectors, setHighlightSelectors] = useState<string[]>([]);
  const [highlightKey, setHighlightKey] = useState(0);
  const [step, setStep] = useState(0);
  const [moreOpen, setMoreOpen] = useState(false);
  const [showPreviewNote, setShowPreviewNote] = useState(
    () => window.localStorage.getItem(PREVIEW_NOTE_KEY) !== "1"
  );
  const [previewKey, setPreviewKey] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState("info");
  const [pageCheck, setPageCheck] = useState<CheckView>(emptyCheck);
  const [proposals, setProposals] = useState<AppPlan[]>([]);
  const [confirmedPlan, setConfirmedPlan] = useState<AppPlan | null>(null);
  const [planRevision, setPlanRevision] = useState(0);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [planIntent, setPlanIntent] = useState<"create" | "update">("create");
  const [understanding, setUnderstanding] = useState<Understanding>(emptyUnderstanding);
  const [interview, setInterview] = useState<Interview | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [editorCheck, setEditorCheck] = useState<CheckView | null>(null);
  const [rejectedCheck, setRejectedCheck] = useState<CheckView | null>(null);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const [searchParams] = useSearchParams();
  const [phonePane, setPhonePane] = useState<"chat" | "stage">("chat");
  const [phoneStudio, setPhoneStudio] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches
  );
  const abortRef = useRef<AbortController | null>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  useDismiss(historyOpen, historyRef, () => setHistoryOpen(false));
  useDismiss(moreOpen, moreRef, () => setMoreOpen(false));

  const markChange = (before: string, after: string) => {
    if (!before || !after || before === after || before.includes("앱을 만들고 있어요")) return;
    setPreviousHtml(before);
    setCompare(false);
    const selectors = diffHtmlSelectors(before, after);
    setHighlightSelectors(selectors.length ? selectors : ["main"]);
    setHighlightKey((value) => value + 1);
  };
  const scroller = useRef<HTMLDivElement>(null);

  const applyBundle = (data: any) => {
    setBundle(data);
    setTitle(data.form?.title || "");
    setDescription(data.form?.description || "");
    const share = data.app?.share || {};
    setWhoCanSubmit(share.whoCanSubmit || "members");
    setWhoCanSee(share.whoCanSee || "own");
    setReceiving(data.app?.status === "closed" ? "paused" : "open");
    setCode(data.app?.html || "");
    setCollections(Array.isArray(data.collections) ? data.collections : []);
    setPageCheck(asCheck(data.app?.check));
    setRejectedCheck(null);
    const plan = data.app?.plan;
    const nextConfirmed = plan?.confirmed?.title ? plan.confirmed as AppPlan : null;
    const nextProposals = Array.isArray(plan?.proposals) ? plan.proposals as AppPlan[] : [];
    setConfirmedPlan(nextConfirmed);
    setProposals(nextProposals);
    setPlanRevision(Number(plan?.revision) || 0);
    setSelectedPlanId((current) => (
      nextProposals.some((item) => item.id === current) ? current : (nextProposals[0]?.id || "")
    ));
    if (plan?.understanding) setUnderstanding({ ...emptyUnderstanding(), ...plan.understanding });
    setInterview(plan?.interview?.message ? plan.interview : null);
    setPicked([]);
    const chat = Array.isArray(data.app?.chat) ? data.app.chat : [];
    if (chat.length) setLines(chat);
    const nextSuggestions = Array.isArray(data.app?.suggestions) && data.app.suggestions.length
      ? data.app.suggestions
      : FALLBACK_SUGGESTIONS;
    setSuggestions(nextSuggestions);
  };

  const load = () => altAppClient.detail(formId).then((data) => {
    applyBundle(data);
    return data;
  });

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [lines, busy, rejectedCheck, proposals]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const apply = () => setPhoneStudio(media.matches);
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (searchParams.get("panel") === "settings") {
      setTab("settings");
      setPhonePane("stage");
    }
  }, [formId, searchParams]);

  const send = async (text: string, mode: "draft" | "edit") => {
    const message = text.trim();
    if (!message || busy) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLines((prev) => [...prev, { role: "user", text: message }]);
    setDraft("");
    setBusy(true);
    setStep(0);
    setNotice("");
    const builtNow = Boolean(html) && !html.includes("앱을 만들고 있어요");
    const timers = [window.setTimeout(() => setStep(1), 350), window.setTimeout(() => setStep(2), 800)];
    try {
      if (!builtNow) {
        const result = await altAppClient.plan(formId, {
          message,
          understanding,
          ...(model.trim() ? { model: model.trim() } : {}),
        }, controller.signal);
        setPlanIntent("create");
        const next = result.proposal ? [result.proposal as AppPlan] : [];
        setProposals(next);
        setSelectedPlanId(next[0]?.id || "");
        if (result.understanding) setUnderstanding({ ...emptyUnderstanding(), ...result.understanding });
        setInterview({
          message: result.message || result.reply,
          question: result.question,
          options: result.options,
          multi: result.multi,
          readyToBuild: result.readyToBuild,
        });
        setPicked([]);
        setLines((prev) => [...prev, {
          role: "assistant",
          text: result.message || result.reply || "조금 더 알려 주세요.",
        }]);
        return;
      }
      const result = await altAppClient.studio(formId, {
        message,
        mode,
        ...(model.trim() ? { model: model.trim() } : {}),
      }, controller.signal);
      if (result.needsPlanConfirm) {
        setPlanIntent("update");
        const next = Array.isArray(result.proposals) ? result.proposals as AppPlan[] : [];
        setProposals(next);
        setSelectedPlanId(next[0]?.id || "");
        setLines((prev) => [...prev, {
          role: "assistant",
          text: result.reply || "화면이나 기록 칸이 바뀝니다. 고친 계획을 확인한 뒤에 반영합니다.",
        }]);
        setTab("plan");
        setPhonePane("chat");
        return;
      }
      if (result.keptPrevious) {
        setRejectedCheck(asCheck(result.check));
        setLines((prev) => [...prev, {
          role: "assistant",
          text: result.reply || "이 요청은 규칙에 맞지 않아 이전 화면을 유지했습니다.",
        }]);
        return;
      }
      setRejectedCheck(null);
      setProposals([]);
      setPlanIntent("create");
      if (Array.isArray(result.collections)) setCollections(result.collections);
      setPageCheck(asCheck(result.app?.check));
      const chat = Array.isArray(result.app?.chat) ? result.app.chat : null;
      if (chat && chat.length) setLines(chat);
      else setLines((prev) => [...prev, { role: "assistant", text: result.reply || "화면을 만들었습니다." }]);
      if (Array.isArray(result.app?.suggestions) && result.app.suggestions.length) {
        setSuggestions(result.app.suggestions);
      }
      if (result.app?.html) {
        markChange(html, result.app.html);
        setCode(result.app.html);
      }
      if (result.form?.title) setTitle(result.form.title);
      if (result.form?.description != null) setDescription(result.form.description);
      if (result.app?.share) {
        setWhoCanSubmit(result.app.share.whoCanSubmit || "members");
        setWhoCanSee(result.app.share.whoCanSee || "own");
      }
      setBundle((prev: any) => ({ ...(prev || {}), ...result }));
      setTab("preview");
      setPhonePane("stage");
    } catch (error) {
      const aborted = controller.signal.aborted || (error as { code?: string })?.code === "ERR_CANCELED";
      setLines((prev) => [...prev, {
        role: "assistant",
        text: aborted ? "만들기를 멈췄습니다." : messageOf(error, "만들지 못했습니다. 다시 말해 주세요."),
      }]);
    } finally {
      timers.forEach((timer) => window.clearTimeout(timer));
      setBusy(false);
    }
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      let data: any = null;
      try {
        data = await altAppClient.detail(formId);
      } catch (error) {
        if (alive) setNotice(messageOf(error, "앱을 불러오지 못했습니다."));
        return;
      }
      if (!alive) return;
      applyBundle(data);
      loadSubmissions().catch(() => undefined);
      const key = `altsis-app-prompt:${formId}`;
      const prompt = sessionStorage.getItem(key);
      const chat = Array.isArray(data.app?.chat) ? data.app.chat : [];
      const placeholder = !data.app?.html || String(data.app.html).includes("앱을 만들고 있어요");
      const opener = prompt || (placeholder && chat.length === 0 ? "시작" : "");
      if (!opener) return;
      if (prompt && chat.some((line: ChatLine) => line.role === "user" && line.text === prompt)) {
        sessionStorage.removeItem(key);
        return;
      }
      let job = studioJobs.get(formId);
      if (!job) {
        job = altAppClient.plan(formId, { message: opener }).finally(() => {
          studioJobs.delete(formId);
        });
        studioJobs.set(formId, job);
      }
      setBusy(true);
      try {
        const result = await job;
        if (!alive) return;
        if (prompt) sessionStorage.removeItem(key);
        applyBundle(result);
        if (!result.app?.chat?.length) {
          setLines(opener === "시작"
            ? [{ role: "assistant", text: result.message || result.reply || "어떤 일을 돕는 앱인가요?" }]
            : [{ role: "user", text: opener }, { role: "assistant", text: result.message || result.reply || "조금 더 알려 주세요." }]);
        }
      } catch (error) {
        if (!alive) return;
        setLines((prev) => [
          ...prev,
          ...(opener === "시작" ? [] : [{ role: "user" as const, text: opener }]),
          { role: "assistant" as const, text: messageOf(error, "만들지 못했습니다. 다시 말해 주세요.") },
        ]);
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => { alive = false; };
  }, [formId]);

  const html = bundle?.app?.html || "";

  useEffect(() => {
    if (!html.trim() || html.includes("앱을 만들고 있어요")) {
      setPageCheck(emptyCheck());
      return undefined;
    }
    const control = new AbortController();
    const timer = window.setTimeout(() => {
      altAppClient.check(html, collections, control.signal)
        .then((result) => {
          if (!control.signal.aborted) setPageCheck(asCheck(result));
        })
        .catch(() => undefined);
    }, 450);
    return () => {
      window.clearTimeout(timer);
      control.abort();
    };
  }, [html, collections]);

  useEffect(() => {
    if (!advanced || code === html) {
      setEditorCheck(null);
      return undefined;
    }
    const control = new AbortController();
    const timer = window.setTimeout(() => {
      altAppClient.check(code, collections, control.signal)
        .then((result) => {
          if (!control.signal.aborted) setEditorCheck(asCheck(result));
        })
        .catch(() => undefined);
    }, 450);
    return () => {
      window.clearTimeout(timer);
      control.abort();
    };
  }, [advanced, code, html, collections]);

  const published = !!bundle?.app?.hasPublished;
  const dirty = !!bundle?.app?.hasUnpublishedChanges;
  const publishLabel = !published ? "게시하기" : dirty ? "다시 게시하기" : "게시됨";
  const revision = bundle?.app?.htmlRevision || 1;
  const chrome = readAppChrome(html);
  const saveChrome = (patch: { theme?: TBmrTheme; accent?: TBmrAccent }) => {
    const next = applyAppChrome(html, patch);
    setCode(next);
    setBundle((prev: any) => ({ ...(prev || {}), app: { ...(prev?.app || {}), html: next } }));
    altAppClient.update(formId, { html: next }).catch((error) => setNotice(messageOf(error, "모습을 저장하지 못했습니다.")));
  };

  const publish = async () => {
    setBusy(true);
    setNotice("");
    try {
      const result = await altAppClient.publish(formId);
      setBundle(result);
      setCode(result.app?.html || "");
      setNotice("게시했습니다. 이제 학생에게 이 화면이 보입니다.");
    } catch (error) {
      setNotice(messageOf(error, "게시하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async () => {
    setBusy(true);
    setNotice("");
    try {
      await altAppClient.update(formId, {
        title,
        description,
        whoCanSubmit,
        whoCanSee,
        ...(published ? { receiving } : {}),
        ...(advanced ? { html: code } : {}),
      });
      await load();
      setNotice("설정을 저장했습니다. 학생에게 보이게 하려면 게시하기를 누르세요.");
    } catch (error) {
      setNotice(messageOf(error, "저장하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };

  const loadSubmissions = async () => {
    const result = await altAppClient.submissions(formId);
    setCollections(result.collections || []);
    setSubmissions(result.records || []);
  };

  const loadVersions = async () => {
    const result = await altAppClient.versions(formId);
    setVersions(result.versions || []);
  };

  useEffect(() => {
    if (tab === "submissions") {
      loadSubmissions().catch((error) => setNotice(messageOf(error, "제출된 내용을 불러오지 못했습니다.")));
    }
    if (tab === "settings") {
      loadVersions().catch(() => setVersions([]));
    }
  }, [tab, formId]);

  const activeCollection = collections[0];
  const fields = activeCollection?.fields || [];
  const rows = useMemo(
    () => submissions.filter((row) => !activeCollection || row.collection === activeCollection.name),
    [submissions, activeCollection]
  );

  const downloadCsv = () => {
    const headers = ["남긴 사람", "시각", ...fields.map((field) => field.label || field.key)];
    const body = rows.map((row) => [
      row.createdByName || "",
      row.createdAt ? new Date(row.createdAt).toLocaleString("ko-KR") : "",
      ...fields.map((field) => row.data?.[field.key] ?? ""),
    ]);
    const csv = `\uFEFF${[headers, ...body]
      .map((line) => line.map((cell) => `"${String(cell ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title || "제출된내용"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const width = device === "phone" ? 390 : device === "tablet" ? 768 : "100%";
  const boardName = bundle?.boardName || bundle?.access?.boardName || "보드";
  const token = bundle?.app?.runnerToken || "";
  const iconSrc = currentUser?.academyId && token ? `/${currentUser.academyId}/apps/${token}/icon.png` : "";
  const policy = parseAppPolicy(html);
  const lastAssistant = lines.reduce((found, line, index) => (line.role === "assistant" ? index : found), -1);
  const clock = (value?: string) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });
  };
  const openRunner = () => {
    if (token && currentUser?.academyId) navigate(`/${currentUser.academyId}/apps/${token}`);
  };
  const setPermission = (id: "camera" | "geolocation", on: boolean) => {
    const nextIds = policy.permissions.filter((item) => item !== id);
    if (on) nextIds.push(id);
    const value = nextIds.join(" ");
    let next = html;
    if (/data-permissions="/i.test(next)) {
      next = next.replace(/data-permissions="[^"]*"/i, `data-permissions="${value}"`);
    } else if (/<html\b/i.test(next)) {
      next = next.replace(/<html\b/i, `<html data-permissions="${value}"`);
    }
    setCode(next);
    setBundle((prev: any) => ({ ...(prev || {}), app: { ...(prev?.app || {}), html: next } }));
    altAppClient.update(formId, { html: next }).catch((error) => setNotice(messageOf(error, "기능을 저장하지 못했습니다.")));
  };
  const restoreLine = (revision?: number) => {
    if (!revision) return;
    altAppClient.restoreDraft(formId, revision)
      .then((result) => {
        applyBundle(result);
        setNotice("그 화면으로 되돌렸습니다. 학생에게 보이게 하려면 다시 게시하세요.");
      })
      .catch((error) => setNotice(messageOf(error, "되돌리지 못했습니다.")));
  };

  const hasBuiltApp = Boolean(html) && !html.includes("앱을 만들고 있어요");
  const greeting = lines.length === 0 && (hasBuiltApp || published) ? EDIT_GREETING : "";

  const sendMode = hasBuiltApp ? "edit" : "draft";
  const publishSolid = !published || dirty;
  const publishBlocked = pageCheck.errors.length > 0;
  const publishReason = publishBlocked
    ? `게시할 수 없습니다. ${pageCheck.errors.slice(0, 3).map((item) => `[${item.rule}] ${item.message}`).join(" ")}`
    : "";
  const shownCheck = editorCheck || pageCheck;
  const selectedPlan = proposals.find((item) => item.id === selectedPlanId) || null;
  const patchPlan = (patch: Partial<AppPlan>) => {
    if (!selectedPlan) return;
    setProposals((prev) => prev.map((item) => (item.id === selectedPlan.id ? { ...item, ...patch } : item)));
  };
  const confirmSelected = async () => {
    if (!selectedPlan || busy) return;
    setBusy(true);
    setNotice("");
    const rebuild = hasBuiltApp && planIntent === "update";
    try {
      const plan = !rebuild && selectedPlan ? {
        ...selectedPlan,
        purpose: understanding.purpose || selectedPlan.purpose,
        audience: understanding.audience || selectedPlan.audience,
        interactions: understanding.records ? [understanding.records] : selectedPlan.interactions,
      } : selectedPlan;
      const result = await altAppClient.confirmPlan(formId, {
        plan,
        rebuild,
        ...(model.trim() ? { model: model.trim() } : {}),
      });
      if (result.keptPrevious) {
        if (result.app) applyBundle(result);
        setRejectedCheck(asCheck(result.check));
        if (!result.app?.chat?.length) {
          setLines((prev) => [...prev, {
            role: "assistant",
            text: result.reply || "이 계획대로는 화면을 저장하지 못했습니다. 이전 화면을 유지합니다.",
          }]);
        }
        return;
      }
      setRejectedCheck(null);
      setPlanIntent("create");
      applyBundle(result);
      if (result.app?.html && !String(result.app.html).includes("앱을 만들고 있어요")) {
        markChange(html, result.app.html);
        setTab("preview");
        setPhonePane("stage");
      }
      if (!result.app?.chat?.length) {
        setLines((prev) => [...prev, {
          role: "assistant",
          text: result.reply || (rebuild ? "계획대로 고쳤습니다." : hasBuiltApp ? "계획을 저장했습니다." : "계획대로 화면을 만들었습니다."),
        }]);
      }
    } catch (error) {
      setNotice(messageOf(error, "계획을 확정하지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };
  const deriveCurrentPlan = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await altAppClient.derivePlan(formId);
      const next = Array.isArray(result.proposals) ? result.proposals as AppPlan[] : [];
      setPlanIntent("create");
      setProposals(next);
      setSelectedPlanId(next[0]?.id || "");
      if (result.app) applyBundle(result);
      if (!result.app?.chat?.length) {
        setLines((prev) => [...prev, { role: "assistant", text: result.reply || "지금 앱에서 계획을 읽어 왔습니다." }]);
      }
      setTab("plan");
    } catch (error) {
      setNotice(messageOf(error, "계획을 만들지 못했습니다."));
    } finally {
      setBusy(false);
    }
  };
  const confirmLabel = planIntent === "update" ? "이 계획으로 고치기" : "이 계획 저장";
  const saveNotes = () => {
    altAppClient.saveUnderstanding(formId, { understanding }).catch((error) => {
      setNotice(messageOf(error, "정리를 저장하지 못했습니다."));
    });
  };
  const choices = !hasBuiltApp ? choiceView(interview) : null;
  const choose = (option: string) => {
    if (!choices) return;
    if (choices.confirm && option === BUILD_ANSWER) {
      confirmSelected();
      return;
    }
    if (choices.multi) {
      setPicked((prev) => (prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]));
      return;
    }
    send(option, "draft");
  };
  const planCards = (plans: AppPlan[]) => (
    <div className={style.planList}>
      {plans.map((plan) => {
        const on = plan.id === selectedPlan?.id;
        return (
          <div key={plan.id} className={`${style.planCard} ${on ? style.planOn : ""}`}>
            <button type="button" className={style.planPick} aria-pressed={on} onClick={() => setSelectedPlanId(plan.id)}>
              <b>{plan.title}</b>
              <span>{plan.audience} · {plan.purpose}</span>
            </button>
            {on && (
              <div className={style.planBody}>
                <label>이름<input value={plan.title} onChange={(event) => patchPlan({ title: event.target.value })} /></label>
                <label>누구를 위한 앱<input value={plan.audience} onChange={(event) => patchPlan({ audience: event.target.value })} /></label>
                <label>목적<textarea value={plan.purpose} onChange={(event) => patchPlan({ purpose: event.target.value })} /></label>
                <p>화면</p>
                <ul>{plan.screens.map((screen) => <li key={screen.name}>{screen.name} · {screen.summary}</li>)}</ul>
                <p>기록</p>
                <ul>
                  {plan.collections.map((collection) => (
                    <li key={collection.name}>{collection.label || collection.name}: {(collection.fields || []).map((field) => field.key).join(", ")}</li>
                  ))}
                </ul>
                <p>기능 {plan.capabilities.length ? plan.capabilities.join(", ") : "기본"} · {plan.policyTemplate === "shared" ? "함께 보기" : plan.policyTemplate === "dashboard" ? "대시보드" : "자기 기록"}</p>
                <label>주요 동작<textarea value={plan.interactions.join("\n")} onChange={(event) => patchPlan({ interactions: event.target.value.split("\n").map((item) => item.trim()).filter(Boolean) })} /></label>
                <Button type="solid" className={style.primaryBtn} disabled={busy} onClick={confirmSelected}>{confirmLabel}</Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
  const openFinding = (item: Finding, source: string) => {
    setTab("settings");
    setPhonePane("stage");
    setSettingsSection("advanced");
    setAdvanced(true);
    window.setTimeout(() => {
      const area = codeRef.current;
      document.getElementById("set-advanced")?.scrollIntoView({ block: "start" });
      if (!area) return;
      area.focus();
      if (area.value !== source || item.line < 1) return;
      const rows = source.split("\n");
      const index = Math.min(Math.max(rows.length - 1, 0), item.line - 1);
      let start = 0;
      for (let i = 0; i < index; i += 1) start += rows[i].length + 1;
      area.setSelectionRange(start, start + (rows[index]?.length || 0));
      area.scrollTop = Math.max(0, index * 20 - 40);
    }, 80);
  };
  const findingList = (title: string, items: Finding[], source: string, tone: "error" | "warn") => (
    items.length ? (
      <div>
        <p className={style.checkLabel}>{title}</p>
        <ul className={style.checkList}>
          {items.map((item, index) => (
            <li key={`${item.rule}-${item.line}-${index}`}>
              <button type="button" className={style.checkItem} onClick={() => openFinding(item, source)}>
                <span className={`${style.checkTag} ${tone === "error" ? style.checkError : style.checkWarn}`}>{tone === "error" ? "막힘" : "경고"}</span>
                <code>{item.rule}{item.line > 0 ? ` · ${item.line}번째 줄` : ""}</code>
                <b>{item.message}</b>
                {item.fix ? <small>{item.fix}</small> : null}
              </button>
            </li>
          ))}
        </ul>
      </div>
    ) : null
  );
  const checkCard = (place: "chat" | "stage") => {
    const rejected = rejectedCheck && (rejectedCheck.errors.length > 0 || rejectedCheck.warnings.length > 0);
    const live = shownCheck.errors.length > 0 || shownCheck.warnings.length > 0;
    if (!rejected && !live) return null;
    const source = editorCheck ? code : html;
    return (
      <section className={`${style.checkCard} ${place === "stage" ? style.stageCheck : ""}`} aria-label="점검">
        <div className={style.checkHd}>
          <b>점검</b>
          <span>{shownCheck.errors.length ? "게시하려면 막히는 문제를 고치세요" : rejected ? "이전 화면은 그대로입니다" : "경고만 있고 게시는 할 수 있어요"}</span>
        </div>
        {rejected && (
          <>
            <p className={style.checkLead}>이번 요청은 저장하지 않았습니다. 이전 화면을 유지합니다.</p>
            {findingList("이번 요청에서 막힌 문제", rejectedCheck.errors, "", "error")}
            {findingList("이번 요청의 경고", rejectedCheck.warnings, "", "warn")}
          </>
        )}
        {findingList("막히는 문제", shownCheck.errors, source, "error")}
        {findingList("경고", shownCheck.warnings, source, "warn")}
      </section>
    );
  };
  const publishButton = (label: string) => (
    <span className={style.publishWrap} title={publishReason || undefined}>
      <Button
        type={publishSolid ? "solid" : "ghost"}
        className={publishSolid ? style.primaryBtn : style.ghostBtn}
        disabled={busy || publishBlocked || (!dirty && published)}
        style={publishReason ? { pointerEvents: "none" } : undefined}
        onClick={publish}
      >
        {label}
      </Button>
    </span>
  );
  const tabs: { id: "preview" | "submissions" | "settings" | "plan"; label: string; short: string }[] = [
    { id: "preview", label: "미리보기", short: "미리보기" },
    { id: "plan", label: "계획", short: "계획" },
    { id: "submissions", label: "제출된 내용", short: "제출" },
    { id: "settings", label: "설정", short: "설정" },
  ];

  return (
    <div className={style.studio}>
      <header className={style.top}>
        <div className={style.topLeft}>
          <button type="button" className={`${style.iconBtn} ${style.backBtn}`} aria-label="뒤로" onClick={onBack}>
            <ActivityGlyph name="back" size={18} />
          </button>
          {iconSrc ? <img className={style.appIcon} src={iconSrc} alt="" /> : <span className={style.appIcon} />}
          <div className={style.ident}>
            <div className={style.crumb}>{boardName} › 활동</div>
            <div className={style.identRow}>
              <b>{title || "새 앱"}</b>
              <span className={style.badge}>{published ? "게시됨" : "초안"}</span>
              <span className={`${style.ver} ${style.desktopOnly}`}>v{revision}</span>
            </div>
          </div>
        </div>
        <div className={`${style.seg} ${style.desktopOnly}`} role="tablist" aria-label="스튜디오 화면">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              {item.id === "submissions" && rows.length > 0 && <i>{rows.length}</i>}
            </button>
          ))}
        </div>
        <div className={`${style.topRight} ${style.desktopOnly}`}>
          {tab === "preview" && (
            <div className={style.seg} role="group" aria-label="화면 크기">
              {(["phone", "tablet", "desktop"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={device === kind}
                  aria-label={kind === "phone" ? "휴대폰" : kind === "tablet" ? "태블릿" : "컴퓨터"}
                  onClick={() => setDevice(kind)}
                >
                  <span className={`${style.deviceIcon} ${style[kind]}`} />
                </button>
              ))}
            </div>
          )}
          <div className={style.menuWrap} ref={historyRef}>
            <button
              type="button"
              className={style.ghost}
              aria-haspopup="menu"
              aria-expanded={historyOpen}
              onClick={() => {
                setMoreOpen(false);
                setHistoryOpen((value) => !value);
              }}
            >
              기록
            </button>
            {historyOpen && (
              <div className={style.menu} role="menu">
                {versions.length === 0 && <p className={style.menuNote}>아직 게시한 적이 없습니다.</p>}
                {versions.map((version) => (
                  <button
                    key={version.revision}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHistoryOpen(false);
                      altAppClient.restoreVersion(formId, version.revision)
                        .then(() => load())
                        .then(() => setNotice("이전 화면을 초안으로 되돌렸습니다."))
                        .catch((error) => setNotice(messageOf(error, "되돌리지 못했습니다.")));
                    }}
                  >
                    v{version.revision}
                    {version.publishedAt && <span className={style.ver}>{formatDotDate(version.publishedAt, true)}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className={style.menuWrap} ref={moreRef}>
            <button
              type="button"
              className={style.iconBtn}
              aria-label="더보기"
              aria-haspopup="menu"
              aria-expanded={moreOpen}
              onClick={() => {
                setHistoryOpen(false);
                setMoreOpen((value) => !value);
              }}
            >
              <ActivityGlyph name="more" size={18} />
            </button>
            {moreOpen && (
              <div className={style.menu} role="menu">
                <button type="button" role="menuitem" onClick={() => { setShareOpen(true); setMoreOpen(false); }}>
                  <ActivityGlyph name="link" />
                  나누기
                </button>
                <button type="button" role="menuitem" onClick={() => { setMoreOpen(false); openRunner(); }}>
                  <ActivityGlyph name="eye" />
                  앱 열기
                </button>
              </div>
            )}
          </div>
          {publishButton(publishLabel)}
        </div>
        <div className={style.phoneOnly}>{publishButton(published && !dirty ? "게시됨" : "게시")}</div>
        <div className={`${style.seg} ${style.phoneTabs} ${style.phoneOnly}`} role="tablist" aria-label="휴대폰 화면">
          <button type="button" role="tab" aria-selected={phonePane === "chat"} onClick={() => setPhonePane("chat")}>대화</button>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={phonePane === "stage" && tab === item.id}
              onClick={() => { setPhonePane("stage"); setTab(item.id); }}
            >
              {item.short}
              {item.id === "submissions" && rows.length > 0 && <i>&nbsp;{rows.length}</i>}
            </button>
          ))}
        </div>
      </header>
      <div className={`${style.main} ${phoneStudio && phonePane === "chat" ? style.chatPane : style.stagePane}`}>
        <section className={style.chat} aria-label="Alter와 대화">
          <div className={style.chatHd}>
            <div className={style.chatBrand}>
              <span className={style.ava}><ActivityGlyph name="spark" size={14} /></span>
              <b>Alter</b>
              <span>앱 만들기 도우미</span>
            </div>
            <button type="button" className={style.iconBtn} aria-label="새 대화" title="새 대화" onClick={() => { setLines([]); setDraft(""); }}>
              <ActivityGlyph name="plus" size={18} />
            </button>
          </div>
          <div className={style.chatList} ref={scroller}>
            <div className={style.day}>오늘</div>
            {greeting && (
              <div className={style.msgAi}>
                <span className={style.ava}><ActivityGlyph name="spark" size={14} /></span>
                <div>
                  <div className={style.aiName}>Alter</div>
                  <p className={style.aiText}>{greeting}</p>
                </div>
              </div>
            )}
            {lines.map((line, index) => {
              if (line.role === "user") {
                return <div key={index} className={style.msgUser}>{line.text}</div>;
              }
              const latest = index === lastAssistant;
              const points = latest && line.revision
                ? line.text.split(/(?<=[.。])\s+/).map((item) => item.trim()).filter(Boolean).slice(0, 3)
                : [];
              return (
                <div key={index} className={style.msgAi}>
                  <span className={style.ava}><ActivityGlyph name="spark" size={14} /></span>
                  <div>
                    <div className={style.aiName}>Alter {clock(line.at) && <small>{clock(line.at)}</small>}</div>
                    <div className={style.aiText}>{line.text}</div>
                    {latest && points.length > 0 && (
                      <div className={style.changes}>
                        <div className={style.changesHd}>
                          <span><i className={style.ver}>v{line.revision || revision}</i> 바꾼 내용 {points.length}가지</span>
                          {line.revision && <button type="button" onClick={() => restoreLine(line.revision)}>되돌리기</button>}
                        </div>
                        <ul>{points.map((point) => <li key={point}>{point}</li>)}</ul>
                      </div>
                    )}
                    {!latest && line.revision && (bundle?.app?.savedRevisions || []).includes(line.revision) && (
                      <button type="button" className={style.restore} onClick={() => restoreLine(line.revision)}>
                        <i className={style.ver}>v{line.revision}</i> 이 버전으로 되돌리기
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {busy && (
              <div className={style.busy} role="status">
                <span className={style.busyBar} aria-hidden><i /></span>
                {(hasBuiltApp ? PROGRESS : ["질문을 고르는 중", "지금까지를 정리", "다음을 묻는 중"])[step]}…
                <button type="button" onClick={() => abortRef.current?.abort()}>취소</button>
              </div>
            )}
            {notice && <p className={style.notice} role="status">{notice}</p>}
            {hasBuiltApp && planIntent === "update" && proposals.length > 0 && planCards(proposals)}
            {checkCard("chat")}
          </div>
          <div className={style.chatFoot}>
            <div className={style.chips}>
              {choices ? (
                <>
                  {choices.options.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={picked.includes(option) ? style.choiceOn : undefined}
                      aria-pressed={choices.multi ? picked.includes(option) : undefined}
                      onClick={() => choose(option)}
                    >
                      {option}
                    </button>
                  ))}
                  {choices.custom && (
                    <button type="button" onClick={() => composerRef.current?.focus()}>{CUSTOM_ANSWER}</button>
                  )}
                  {choices.multi && picked.length > 0 && (
                    <button type="button" onClick={() => send(picked.join(", "), "draft")}>이 선택으로 답하기</button>
                  )}
                </>
              ) : hasBuiltApp ? suggestions.map((example) => (
                <button key={example} type="button" onClick={() => send(example, sendMode)}>{example}</button>
              )) : null}
            </div>
            <form
              className={style.composer}
              onSubmit={(event) => {
                event.preventDefault();
                send(draft, sendMode);
              }}
            >
              <textarea
                ref={composerRef}
                aria-label="앱에게 할 말"
                value={draft}
                placeholder={hasBuiltApp ? "고치고 싶은 점을 말해 주세요" : "답하거나, 더 하고 싶은 말을 적어 주세요"}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    send(draft, sendMode);
                  }
                }}
              />
              <div className={style.composerBar}>
                <span>Enter로 보내기</span>
                <Button
                  type={draft.trim() ? "solid" : "ghost"}
                  className={draft.trim() ? style.primaryBtn : style.ghostBtn}
                  disabled={busy || !draft.trim()}
                  onClick={() => send(draft, sendMode)}
                >
                  보내기
                </Button>
              </div>
            </form>
          </div>
        </section>
        {tab === "preview" && (
          <section className={style.preview} aria-label="미리보기">
            <div className={style.pvBar}>
              <span className={style.pvNote}>
                <span>미리보기{showPreviewNote ? " · 저장되지 않는 예시 데이터" : ""}</span>
                {showPreviewNote && (
                  <button
                    type="button"
                    aria-label="안내 닫기"
                    title="안내 닫기"
                    onClick={() => {
                      window.localStorage.setItem(PREVIEW_NOTE_KEY, "1");
                      setShowPreviewNote(false);
                    }}
                  >
                    <ActivityGlyph name="close" size={14} />
                  </button>
                )}
              </span>
              <span className={style.pvActions}>
                <button type="button" onClick={() => setPreviewKey((value) => value + 1)}>처음부터</button>
                <button type="button" onClick={openRunner}>크게 보기</button>
                {previousHtml && (
                  <button type="button" aria-pressed={compare} onClick={() => setCompare((value) => !value)}>{compare ? "지금 화면" : "이전과 비교"}</button>
                )}
              </span>
            </div>
            {checkCard("stage")}
            <div className={style.pvWrap}>
              <div className={style.frame} style={{ width }}>
                <div className={style.chrome}>
                  <span className={style.dots}><i /><i /><i /></span>
                  <span className={style.url}>{title || "앱"} · {boardName}</span>
                </div>
                <AltAppFrame
                  key={previewKey}
                  html={compare && previousHtml ? previousHtml : html}
                  highlightSelectors={compare ? NO_HIGHLIGHT : highlightSelectors}
                  highlightKey={highlightKey}
                  formId={formId}
                  runnerToken={token}
                  user={user}
                  preview
                  collections={collections}
                  appMeta={{ title, boardName, roleLabel: "선생님" }}
                />
              </div>
            </div>
          </section>
        )}
        {tab === "submissions" && (
          <section className={style.sheet} aria-label="제출된 내용">
            <div className={style.sheetBar}>
              <span>제출된 내용 <b>{rows.length}</b></span>
              <Button type="ghost" className={style.ghostBtn} onClick={downloadCsv}>표로 내려받기</Button>
            </div>
            {rows.length === 0 ? <p className={style.empty}>아직 제출된 내용이 없습니다.</p> : (
              <div className={style.tableWrap}>
                <table>
                  <thead>
                    <tr>
                      <th>남긴 사람</th>
                      <th>시각</th>
                      {fields.map((field) => <th key={field.key}>{field.label || field.key}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row._id}>
                        <td>{row.createdByName || "이름 없음"}</td>
                        <td>{formatDotDate(row.createdAt, true)}</td>
                        {fields.map((field) => <td key={field.key}>{String(row.data?.[field.key] ?? "")}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        {tab === "plan" && (
          <section className={style.sheet} aria-label="계획">
            <div className={style.sheetBar}>
              <span>계획 {planRevision > 0 ? <b>v{planRevision}</b> : null}</span>
              {hasBuiltApp && (
                <Button type="ghost" className={style.ghostBtn} disabled={busy} onClick={deriveCurrentPlan}>계획 만들기</Button>
              )}
            </div>
            <article className={style.planCard}>
              <b>지금까지 정리된 내용</b>
              <div className={style.planBody}>
                <label>목적<input value={understanding.purpose} onChange={(event) => setUnderstanding((prev) => ({ ...prev, purpose: event.target.value }))} onBlur={saveNotes} /></label>
                <label>누가 쓰나요<input value={understanding.audience} onChange={(event) => setUnderstanding((prev) => ({ ...prev, audience: event.target.value }))} onBlur={saveNotes} /></label>
                <label>남기는 것<input value={understanding.records} onChange={(event) => setUnderstanding((prev) => ({ ...prev, records: event.target.value }))} onBlur={saveNotes} /></label>
                <label>화면<input value={understanding.screens} onChange={(event) => setUnderstanding((prev) => ({ ...prev, screens: event.target.value }))} onBlur={saveNotes} /></label>
                <label>누가 보나요<input value={understanding.permissions} onChange={(event) => setUnderstanding((prev) => ({ ...prev, permissions: event.target.value }))} onBlur={saveNotes} /></label>
              </div>
            </article>
            {confirmedPlan && (
              <article className={style.planCard}>
                <b>{confirmedPlan.title}</b>
                <span>{confirmedPlan.audience} · {confirmedPlan.purpose}</span>
                <ul>
                  {confirmedPlan.screens.map((screen) => <li key={screen.name}>{screen.name} · {screen.summary}</li>)}
                  {confirmedPlan.collections.map((collection) => (
                    <li key={collection.name}>{collection.label || collection.name}: {(collection.fields || []).map((field) => field.key).join(", ")}</li>
                  ))}
                </ul>
              </article>
            )}
            {hasBuiltApp && !confirmedPlan && proposals.length === 0 && !understanding.purpose && (
              <p className={style.empty}>아직 계획이 없습니다. 지금 화면에서 읽어 올 수 있어요.</p>
            )}
            {hasBuiltApp && proposals.length > 0 && planCards(proposals)}
          </section>
        )}
        {tab === "settings" && (
          <section className={style.settings} aria-label="설정">
            <nav className={style.sNav} aria-label="설정 항목">
              {[
                ["info", "기본 정보"],
                ["look", "모습"],
                ["who", "누가 쓰나요"],
                ["caps", "쓰는 기능"],
                ["advanced", "고급"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-current={settingsSection === id}
                  onClick={() => {
                    setSettingsSection(id);
                    document.getElementById(`set-${id}`)?.scrollIntoView({ block: "start", behavior: "smooth" });
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
            <div className={style.cards}>
              {checkCard("stage")}
              <article className={style.card} id="set-info">
                <div className={style.cardHead}>
                  <div>
                    <h3>기본 정보</h3>
                    <p>보드에서 학생들에게 보이는 이름과 설명이에요.</p>
                  </div>
                </div>
                <div className={style.nameRow}>
                  {iconSrc ? <img className={style.appIcon} src={iconSrc} alt="" /> : <span className={style.appIcon} />}
                  <div className={style.field}>
                    <Input label="이름" value={title} onChange={(event: { target: { value: string } }) => setTitle(event.target.value)} />
                  </div>
                </div>
                <div className={`${areaStyle.textarea_container} ${style.field}`}>
                  <label className={areaStyle.label} htmlFor="app-description">설명</label>
                  <textarea id="app-description" className={areaStyle.textarea} value={description} onChange={(event) => setDescription(event.target.value)} />
                </div>
              </article>
              <article className={style.card} id="set-look">
                <div className={style.cardHead}>
                  <div>
                    <h3>모습</h3>
                    <p>바꿔도 Alter를 다시 부르지 않아요. 바로 미리보기에 반영돼요.</p>
                  </div>
                  <div className={style.swatches} role="group" aria-label="강조 색">
                    {ACCENT_CHOICES.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={chrome.accent === item.id}
                        style={{ background: item.color }}
                        aria-label={item.label}
                        title={item.label}
                        onClick={() => saveChrome({ accent: item.id })}
                      />
                    ))}
                  </div>
                </div>
                <div className={style.themes} role="group" aria-label="앱 모습">
                  {THEME_CHOICES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`${style.option} ${style.themeOption}`}
                      aria-pressed={chrome.theme === item.id}
                      onClick={() => saveChrome({ theme: item.id })}
                    >
                      <span className={item.id === "bmr" ? style.thumbHard : item.id === "soft" ? style.thumbSoft : style.thumbCalm}>Aa</span>
                      <b>{item.id === "bmr" ? "기본 · 또렷하게" : item.label}</b>
                    </button>
                  ))}
                </div>
              </article>
              <article className={style.card} id="set-who">
                <h3>누가 쓰나요</h3>
                <div className={style.optionGroup} role="radiogroup" aria-label="기록을 남기는 사람">
                  {[
                    ["members", "참여하는 사람 모두", "보드 학생이 각자 기록을 남겨요"],
                    ["staff", "선생님만", "선생님만 남기고 학생은 봐요"],
                  ].map(([id, label, hint]) => (
                    <button key={id} type="button" role="radio" aria-checked={whoCanSubmit === id} className={style.option} onClick={() => setWhoCanSubmit(id)}>
                      <span className={style.radio} />
                      <span><b>{label}</b><span>{hint}</span></span>
                    </button>
                  ))}
                </div>
                <div className={style.optionGroup} role="radiogroup" aria-label="기록을 보는 범위">
                  {[
                    ["own", "내 기록만 보기", "학생은 자기 기록만 봐요"],
                    ["all", "서로 보기", "다른 친구 기록도 볼 수 있어요"],
                  ].map(([id, label, hint]) => (
                    <button key={id} type="button" role="radio" aria-checked={whoCanSee === id} className={style.option} onClick={() => setWhoCanSee(id)}>
                      <span className={style.radio} />
                      <span><b>{label}</b><span>{hint}</span></span>
                    </button>
                  ))}
                </div>
                {published && (
                  <div className={style.optionGroup} role="radiogroup" aria-label="받기">
                    {[
                      ["open", "받는 중", "지금 내용을 받아요"],
                      ["paused", "잠시 멈춤", "새 내용을 받지 않아요"],
                    ].map(([id, label, hint]) => (
                      <button key={id} type="button" role="radio" aria-checked={receiving === id} className={style.option} onClick={() => setReceiving(id)}>
                        <span className={style.radio} />
                        <span><b>{label}</b><span>{hint}</span></span>
                      </button>
                    ))}
                  </div>
                )}
              </article>
              <article className={style.card} id="set-caps">
                <div className={style.cardHead}>
                  <div>
                    <h3>쓰는 기능</h3>
                    <p>앱이 쓰는 기능이에요. 켠 것만 학생 기기에서 물어봐요.</p>
                  </div>
                </div>
                <div>
                  <div className={style.cap}>
                    <div><b>카메라</b><span>사진을 찍어 남겨요</span></div>
                    <ToggleSwitch checked={policy.permissions.includes("camera")} onChange={(on) => setPermission("camera", on)} />
                  </div>
                  <div className={style.cap}>
                    <div><b>위치</b><span>이 앱은 위치를 사용해요</span></div>
                    <ToggleSwitch checked={policy.permissions.includes("geolocation")} onChange={(on) => setPermission("geolocation", on)} />
                  </div>
                </div>
              </article>
              <article className={style.card} id="set-advanced">
                <button type="button" className={style.advancedBtn} aria-expanded={advanced} onClick={() => setAdvanced((value) => !value)}>
                  고급 <span>{advanced ? "접기" : "펼치기"}</span>
                </button>
                {advanced && (
                  <>
                    <div className={style.field}>
                      <Input label="AI 이름" value={model} placeholder="비우면 학교 기본값을 씁니다" onChange={(event: { target: { value: string } }) => setModel(event.target.value)} />
                    </div>
                    <div className={`${areaStyle.textarea_container} ${style.field}`}>
                      <label className={areaStyle.label} htmlFor="app-code">화면 원본</label>
                      <textarea id="app-code" ref={codeRef} className={areaStyle.textarea} value={code} rows={8} onChange={(event) => setCode(event.target.value)} />
                    </div>
                  </>
                )}
              </article>
              <div className={style.saveRow}>
                <Button type="solid" className={style.primaryBtn} disabled={busy} onClick={saveSettings}>설정 저장</Button>
              </div>
            </div>
          </section>
        )}
      </div>
      {shareOpen && token && currentUser?.academyId && (
        <AppShare
          academyId={currentUser.academyId}
          token={token}
          shortCode={bundle?.app?.shortCode || ""}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
};

export default AltAppStudio;
