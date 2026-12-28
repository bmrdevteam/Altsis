import i18n from "i18n";
import { Extension } from "@tiptap/core";
import Suggestion, { type SuggestionOptions } from "@tiptap/suggestion";
import { ReactRenderer } from "@tiptap/react";
import { PluginKey } from "@tiptap/pm/state";
import SlashCommandList, {
  type SlashCommandItem,
} from "../SlashCommandList";

export type SlashDialogActions = {
  openImage?: () => void;
  openYouTube?: () => void;
  openEmbed?: () => void;
  openMath?: () => void;
  openTable?: () => void;
  openFootnote?: () => void;
};

const slashPluginKey = new PluginKey("slashCommand");

export const createSlashSuggestion = (
  getActions: () => SlashDialogActions
): Omit<SuggestionOptions<SlashCommandItem>, "editor"> => ({
  char: "/",
  pluginKey: slashPluginKey,
  allowSpaces: false,
  allowedPrefixes: [" ", "\n"],
  allow: ({ state, range }) => {
    const $from = state.doc.resolve(range.from);
    const parent = $from.parent;
    if (parent.type.name !== "paragraph") return false;
    // 빈 단락(또는 `/` 쿼리만 있는 단락)에서만 허용
    const text = parent.textContent.trim();
    return text === "" || /^\/\S*$/.test(text);
  },
  items: ({ query, editor }) => {
    const actions = getActions();
    const all: SlashCommandItem[] = [
      {
        title: i18n.t("editor:heading.h1"),
        keywords: ["h1", "제목1", "heading"],
        command: () =>
          editor.chain().focus().toggleHeading({ level: 1 }).run(),
      },
      {
        title: i18n.t("editor:heading.h2"),
        keywords: ["h2", "제목2"],
        command: () =>
          editor.chain().focus().toggleHeading({ level: 2 }).run(),
      },
      {
        title: i18n.t("editor:heading.h3"),
        keywords: ["h3", "제목3"],
        command: () =>
          editor.chain().focus().toggleHeading({ level: 3 }).run(),
      },
      {
        title: i18n.t("editor:heading.h4"),
        keywords: ["h4", "제목4"],
        command: () =>
          editor.chain().focus().toggleHeading({ level: 4 }).run(),
      },
      {
        title: i18n.t("editor:heading.h5"),
        keywords: ["h5", "제목5"],
        command: () =>
          editor.chain().focus().toggleHeading({ level: 5 }).run(),
      },
      {
        title: i18n.t("editor:heading.h6"),
        keywords: ["h6", "제목6"],
        command: () =>
          editor.chain().focus().toggleHeading({ level: 6 }).run(),
      },
      {
        title: i18n.t("editor:c.bullet"),
        keywords: ["bullet", "목록", "ul"],
        command: () => editor.chain().focus().toggleBulletList().run(),
      },
      {
        title: i18n.t("editor:c.ordered"),
        keywords: ["ordered", "번호", "ol"],
        command: () => editor.chain().focus().toggleOrderedList().run(),
      },
      {
        title: i18n.t("editor:c.checklist"),
        keywords: ["todo", "체크리스트", "task"],
        command: () => editor.chain().focus().toggleTaskList().run(),
      },
      {
        title: i18n.t("editor:slash.inlineCheck"),
        keywords: ["인라인체크", "checkbox", "체크"],
        command: () =>
          editor
            .chain()
            .focus()
            .insertContent({
              type: "inlineCheckbox",
              attrs: { checked: false },
            })
            .run(),
      },
      {
        title: i18n.t("editor:tb.quote"),
        keywords: ["quote", "인용"],
        command: () => editor.chain().focus().toggleBlockquote().run(),
      },
      {
        title: i18n.t("editor:c.divider"),
        keywords: ["hr", "구분선", "가로줄"],
        command: () => editor.chain().focus().setHorizontalRule().run(),
      },
      {
        title: i18n.t("editor:c.table"),
        keywords: ["table", "표"],
        command: () => actions.openTable?.(),
      },
      {
        title: i18n.t("editor:c.codeBlock"),
        keywords: ["code", "코드"],
        command: () => editor.chain().focus().toggleCodeBlock().run(),
      },
      {
        title: i18n.t("editor:c.image"),
        keywords: ["image", "이미지", "img"],
        command: () => actions.openImage?.(),
      },
      {
        title: "YouTube",
        keywords: ["youtube", "영상", "비디오"],
        command: () => actions.openYouTube?.(),
      },
      {
        title: i18n.t("editor:c.canvas"),
        keywords: ["html", "embed", "임베드", "캔버스", "canvas"],
        command: () => actions.openEmbed?.(),
      },
      {
        title: i18n.t("editor:c.math"),
        keywords: ["math", "수식", "latex"],
        command: () => actions.openMath?.(),
      },
      {
        title: i18n.t("editor:paper.break"),
        keywords: ["page", "쪽", "페이지"],
        command: () => editor.chain().focus().setPageBreak().run(),
      },
      {
        title: i18n.t("editor:toc.name"),
        keywords: ["toc", "목차", "차례"],
        command: () => editor.chain().focus().insertToc().run(),
      },
      {
        title: i18n.t("editor:footnote.name"),
        keywords: ["footnote", "각주"],
        command: () => actions.openFootnote?.(),
      },
    ];

    const q = (query || "").toLowerCase().trim();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.toLowerCase().includes(q))
    );
  },
  command: ({ editor, range, props }) => {
    // 슬래시 쿼리 텍스트 제거 후 명령 실행
    editor
      .chain()
      .focus()
      .deleteRange(range)
      .run();
    props.command();
  },
  render: () => {
    let component: ReactRenderer | null = null;
    let popup: HTMLDivElement | null = null;

    return {
      onStart: (props: any) => {
        component = new ReactRenderer(SlashCommandList, {
          props: {
            items: props.items,
            command: (item: SlashCommandItem) => props.command(item),
          },
          editor: props.editor,
        });
        popup = document.createElement("div");
        popup.style.position = "absolute";
        popup.style.zIndex = "9999"; // 편집기 안 메뉴와 같은 층(전체 화면 1500 위)
        popup.appendChild(component.element);
        document.body.appendChild(popup);
        const rect = props.clientRect?.();
        if (rect && popup) {
          popup.style.left = `${rect.left + window.scrollX}px`;
          popup.style.top = `${rect.bottom + window.scrollY + 4}px`;
        }
      },
      onUpdate: (props: any) => {
        component?.updateProps({
          items: props.items,
          command: (item: SlashCommandItem) => props.command(item),
        });
        const rect = props.clientRect?.();
        if (rect && popup) {
          popup.style.left = `${rect.left + window.scrollX}px`;
          popup.style.top = `${rect.bottom + window.scrollY + 4}px`;
        }
      },
      onKeyDown: (props: any) => {
        if (props.event.key === "Escape") {
          popup?.remove();
          component?.destroy();
          return true;
        }
        return (component?.ref as any)?.onKeyDown(props) ?? false;
      },
      onExit: () => {
        popup?.remove();
        component?.destroy();
      },
    };
  },
});

export const SlashCommand = Extension.create<{
  getActions: () => SlashDialogActions;
}>({
  name: "slashCommand",

  addOptions() {
    return {
      getActions: () => ({}),
    };
  },

  addProseMirrorPlugins() {
    return [
      Suggestion({
        editor: this.editor,
        ...createSlashSuggestion(this.options.getActions),
      }),
    ];
  },
});
