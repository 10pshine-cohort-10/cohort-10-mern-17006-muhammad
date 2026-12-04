import { EditorContent, useEditor } from "@tiptap/react";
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

  if (!editor) return null;

  const run = () => editor.chain().focus();

  return (
    <div className="editor">
      <div className="toolbar">
        <EditorButton
          label="B"
          active={editor.isActive("bold")}
          action={() => run().toggleBold().run()}
        />
        <EditorButton
          label="I"
          active={editor.isActive("italic")}
          action={() => run().toggleItalic().run()}
        />
        <EditorButton
          label="H1"
          active={editor.isActive("heading", { level: 1 })}
          action={() => run().toggleHeading({ level: 1 }).run()}
        />
        <EditorButton
          label="H2"
          active={editor.isActive("heading", { level: 2 })}
          action={() => run().toggleHeading({ level: 2 }).run()}
        />
        <EditorButton
          label="List"
          active={editor.isActive("bulletList")}
          action={() => run().toggleBulletList().run()}
        />
        <EditorButton
          label="1. List"
          active={editor.isActive("orderedList")}
          action={() => run().toggleOrderedList().run()}
        />
        <EditorButton
          label="Quote"
          active={editor.isActive("blockquote")}
          action={() => run().toggleBlockquote().run()}
        />
        <EditorButton
          label="Code"
          active={editor.isActive("codeBlock")}
          action={() => run().toggleCodeBlock().run()}
        />
      </div>
      <div className="editor-body">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
