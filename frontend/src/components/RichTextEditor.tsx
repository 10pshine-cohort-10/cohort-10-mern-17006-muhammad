import { useEffect, type ReactNode } from "react";
import {
  Bold,
  Code2,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Quote,
} from "lucide-react";
import { EditorContent, Node, mergeAttributes, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

const spanAttributes = () => ({
  colspan: {
    default: 1,
    parseHTML: (element: HTMLElement) => {
      const value = Number.parseInt(element.getAttribute("colspan") ?? "1", 10);
      return Number.isFinite(value) && value > 1 ? value : 1;
    },
    renderHTML: (attributes: Record<string, unknown>) =>
      typeof attributes.colspan === "number" && attributes.colspan > 1
        ? { colspan: attributes.colspan }
        : {},
  },
  rowspan: {
    default: 1,
    parseHTML: (element: HTMLElement) => {
      const value = Number.parseInt(element.getAttribute("rowspan") ?? "1", 10);
      return Number.isFinite(value) && value > 1 ? value : 1;
    },
    renderHTML: (attributes: Record<string, unknown>) =>
      typeof attributes.rowspan === "number" && attributes.rowspan > 1
        ? { rowspan: attributes.rowspan }
        : {},
  },
});

const TableNode = Node.create({
  name: "table",
  group: "block",
  content: "(tableCaption | tableColGroup | tableHead | tableBody | tableFoot | tableRow)+",
  isolating: true,
  parseHTML: () => [{ tag: "table" }],
  renderHTML: ({ HTMLAttributes }) => ["table", mergeAttributes(HTMLAttributes), 0],
});

const TableCaption = Node.create({
  name: "tableCaption",
  content: "inline*",
  parseHTML: () => [{ tag: "caption" }],
  renderHTML: ({ HTMLAttributes }) => ["caption", mergeAttributes(HTMLAttributes), 0],
});

const TableColGroup = Node.create({
  name: "tableColGroup",
  content: "tableCol*",
  parseHTML: () => [{ tag: "colgroup" }],
  renderHTML: ({ HTMLAttributes }) => ["colgroup", mergeAttributes(HTMLAttributes), 0],
});

const TableCol = Node.create({
  name: "tableCol",
  atom: true,
  parseHTML: () => [{ tag: "col" }],
  renderHTML: ({ HTMLAttributes }) => ["col", mergeAttributes(HTMLAttributes)],
});

const TableHead = Node.create({
  name: "tableHead",
  content: "tableRow+",
  parseHTML: () => [{ tag: "thead" }],
  renderHTML: ({ HTMLAttributes }) => ["thead", mergeAttributes(HTMLAttributes), 0],
});

const TableBody = Node.create({
  name: "tableBody",
  content: "tableRow+",
  parseHTML: () => [{ tag: "tbody" }],
  renderHTML: ({ HTMLAttributes }) => ["tbody", mergeAttributes(HTMLAttributes), 0],
});

const TableFoot = Node.create({
  name: "tableFoot",
  content: "tableRow+",
  parseHTML: () => [{ tag: "tfoot" }],
  renderHTML: ({ HTMLAttributes }) => ["tfoot", mergeAttributes(HTMLAttributes), 0],
});

const TableRow = Node.create({
  name: "tableRow",
  content: "(tableCell | tableHeader)+",
  parseHTML: () => [{ tag: "tr" }],
  renderHTML: ({ HTMLAttributes }) => ["tr", mergeAttributes(HTMLAttributes), 0],
});

const TableHeader = Node.create({
  name: "tableHeader",
  content: "block*",
  isolating: true,
  addAttributes: spanAttributes,
  parseHTML: () => [{ tag: "th" }],
  renderHTML: ({ HTMLAttributes }) => ["th", mergeAttributes(HTMLAttributes), 0],
});

const TableCell = Node.create({
  name: "tableCell",
  content: "block*",
  isolating: true,
  addAttributes: spanAttributes,
  parseHTML: () => [{ tag: "td" }],
  renderHTML: ({ HTMLAttributes }) => ["td", mergeAttributes(HTMLAttributes), 0],
});

const TABLE_EXTENSIONS = [
  TableNode,
  TableCaption,
  TableColGroup,
  TableCol,
  TableHead,
  TableBody,
  TableFoot,
  TableRow,
  TableHeader,
  TableCell,
];

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  disabled?: boolean;
}

interface EditorButtonProps {
  label: string;
  icon: ReactNode;
  active: boolean;
  disabled?: boolean;
  action: () => void;
}

function EditorButton({ label, icon, active, disabled, action }: EditorButtonProps) {
  return (
    <button
      type="button"
      className={active ? "active" : ""}
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={action}
    >
      {icon}
    </button>
  );
}

export default function RichTextEditor({
  value,
  onChange,
  disabled = false,
}: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [StarterKit, ...TABLE_EXTENSIONS],
    content: value,
    editable: !disabled,
    onUpdate: ({ editor: updatedEditor }) => onChange(updatedEditor.getHTML()),
  });
  const toolbarState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      const isMarkActive = (mark: "bold" | "italic") =>
        currentEditor.isActive(mark) ||
        currentEditor.state.storedMarks?.some(
          (storedMark) => storedMark.type.name === mark,
        ) === true;

      return {
        bold: isMarkActive("bold"),
        italic: isMarkActive("italic"),
        heading1: currentEditor.isActive("heading", { level: 1 }),
        heading2: currentEditor.isActive("heading", { level: 2 }),
        bulletList: currentEditor.isActive("bulletList"),
        orderedList: currentEditor.isActive("orderedList"),
        blockquote: currentEditor.isActive("blockquote"),
        codeBlock: currentEditor.isActive("codeBlock"),
      };
    },
  });

  useEffect(() => {
    if (editor && editor.getHTML() !== value) {
      editor.commands.setContent(value, { emitUpdate: false });
    }
  }, [editor, value]);

  useEffect(() => {
    if (editor && editor.isEditable !== !disabled) {
      editor.setEditable(!disabled, false);
    }
  }, [editor, disabled]);

  if (!editor) return null;

  const run = () => editor.chain().focus();
  return (
    <div className="editor">
      <div className="toolbar">
        <EditorButton
          label="B"
          icon={<Bold size={16} aria-hidden="true" />}
          active={toolbarState.bold}
          disabled={disabled}
          action={() => run().toggleBold().run()}
        />
        <EditorButton
          label="Italic"
          icon={<Italic size={16} aria-hidden="true" />}
          active={toolbarState.italic}
          disabled={disabled}
          action={() => run().toggleItalic().run()}
        />
        <EditorButton
          label="Heading 1"
          icon={<Heading1 size={17} aria-hidden="true" />}
          active={toolbarState.heading1}
          disabled={disabled}
          action={() => run().toggleHeading({ level: 1 }).run()}
        />
        <EditorButton
          label="Heading 2"
          icon={<Heading2 size={17} aria-hidden="true" />}
          active={toolbarState.heading2}
          disabled={disabled}
          action={() => run().toggleHeading({ level: 2 }).run()}
        />
        <EditorButton
          label="Bulleted list"
          icon={<List size={16} aria-hidden="true" />}
          active={toolbarState.bulletList}
          disabled={disabled}
          action={() => run().toggleBulletList().run()}
        />
        <EditorButton
          label="Numbered list"
          icon={<ListOrdered size={16} aria-hidden="true" />}
          active={toolbarState.orderedList}
          disabled={disabled}
          action={() => run().toggleOrderedList().run()}
        />
        <EditorButton
          label="Quote"
          icon={<Quote size={16} aria-hidden="true" />}
          active={toolbarState.blockquote}
          disabled={disabled}
          action={() => run().toggleBlockquote().run()}
        />
        <EditorButton
          label="Code block"
          icon={<Code2 size={16} aria-hidden="true" />}
          active={toolbarState.codeBlock}
          disabled={disabled}
          action={() => run().toggleCodeBlock().run()}
        />
      </div>
      <div
        className="editor-body"
        onMouseDown={(event) => {
          if (disabled) return;
          const target = event.target as HTMLElement;
          if (!target.closest(".tiptap")) {
            event.preventDefault();
            editor.commands.focus();
          }
        }}
        onClick={(event) => {
          if (disabled) return;
          const target = event.target as HTMLElement;
          if (!target.closest(".tiptap")) {
            editor.commands.focus();
          }
        }}
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
