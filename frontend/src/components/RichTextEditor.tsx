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
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
}

interface EditorButtonProps {
  label: string;
  icon: ReactNode;
  active: boolean;
  action: () => void;
}

function EditorButton({ label, icon, active, action }: EditorButtonProps) {
  return (
    <button
      type="button"
      className={active ? "active" : ""}
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={action}
    >
      {icon}
    </button>
  );
}

export default function RichTextEditor({ value, onChange }: RichTextEditorProps) {
  const editor = useEditor({
    extensions: [StarterKit],
    content: value,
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

  if (!editor) return null;

  const run = () => editor.chain().focus();
  return (
    <div className="editor">
      <div className="toolbar">
        <EditorButton
          label="B"
          icon={<Bold size={16} aria-hidden="true" />}
          active={toolbarState.bold}
          action={() => run().toggleBold().run()}
        />
        <EditorButton
          label="Italic"
          icon={<Italic size={16} aria-hidden="true" />}
          active={toolbarState.italic}
          action={() => run().toggleItalic().run()}
        />
        <EditorButton
          label="Heading 1"
          icon={<Heading1 size={17} aria-hidden="true" />}
          active={toolbarState.heading1}
          action={() => run().toggleHeading({ level: 1 }).run()}
        />
        <EditorButton
          label="Heading 2"
          icon={<Heading2 size={17} aria-hidden="true" />}
          active={toolbarState.heading2}
          action={() => run().toggleHeading({ level: 2 }).run()}
        />
        <EditorButton
          label="Bulleted list"
          icon={<List size={16} aria-hidden="true" />}
          active={toolbarState.bulletList}
          action={() => run().toggleBulletList().run()}
        />
        <EditorButton
          label="Numbered list"
          icon={<ListOrdered size={16} aria-hidden="true" />}
          active={toolbarState.orderedList}
          action={() => run().toggleOrderedList().run()}
        />
        <EditorButton
          label="Quote"
          icon={<Quote size={16} aria-hidden="true" />}
          active={toolbarState.blockquote}
          action={() => run().toggleBlockquote().run()}
        />
        <EditorButton
          label="Code block"
          icon={<Code2 size={16} aria-hidden="true" />}
          active={toolbarState.codeBlock}
          action={() => run().toggleCodeBlock().run()}
        />
      </div>
      <div className="editor-body">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
