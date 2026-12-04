import { useEffect } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
}

interface EditorButtonProps {
  label: string;
  active: boolean;
  action: () => void;
}

function EditorButton({ label, active, action }: EditorButtonProps) {
  return (
    <button
      type="button"
      className={active ? "active" : ""}
      aria-pressed={active}
      onClick={action}
    >
      {label}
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
          active={toolbarState.bold}
          action={() => run().toggleBold().run()}
        />
        <EditorButton
          label="I"
          active={toolbarState.italic}
          action={() => run().toggleItalic().run()}
        />
        <EditorButton
          label="H1"
          active={toolbarState.heading1}
          action={() => run().toggleHeading({ level: 1 }).run()}
        />
        <EditorButton
          label="H2"
          active={toolbarState.heading2}
          action={() => run().toggleHeading({ level: 2 }).run()}
        />
        <EditorButton
          label="List"
          active={toolbarState.bulletList}
          action={() => run().toggleBulletList().run()}
        />
        <EditorButton
          label="1. List"
          active={toolbarState.orderedList}
          action={() => run().toggleOrderedList().run()}
        />
        <EditorButton
          label="Quote"
          active={toolbarState.blockquote}
          action={() => run().toggleBlockquote().run()}
        />
        <EditorButton
          label="Code"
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
