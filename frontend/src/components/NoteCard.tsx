import { Link } from "react-router-dom";
import { CalendarDays, Pencil, Trash2 } from "lucide-react";
import type { Note } from "../types/note";
import { stripHtml } from "../utils/html";

interface NoteCardProps {
  note: Note;
  onDelete: (id: string) => void;
}

export default function NoteCard({ note, onDelete }: NoteCardProps) {
  const previewText = stripHtml(note.content).trim();
  const previewLimit = 80;
  const previewEnd = previewText.slice(0, previewLimit);
  const wordBoundary = previewEnd.lastIndexOf(" ");
  const preview =
    previewText.length > previewLimit
      ? `${previewEnd.slice(0, wordBoundary > 0 ? wordBoundary : previewEnd.length).trimEnd()}…`
      : previewText;

  return (
    <article className="note-card">
      <div className="card note-card-surface">
        <Link
          to={`/notes/${note.id}/view`}
          className="note-card-link"
          aria-label={`View ${note.title}`}
        >
          <h3>{note.title}</h3>
          <p className="note-card-preview">{preview || <em>No content</em>}</p>
        </Link>
        <div className="row space note-card-footer">
          <Link
            to={`/notes/${note.id}/view`}
            className="muted note-card-updated"
            aria-label={`View ${note.title}`}
          >
            <CalendarDays size={13} aria-hidden="true" />
            {new Date(note.updatedAt).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
            })}
          </Link>
          <div className="row">
            <Link
              to={`/notes/${note.id}`}
              className="btn-link btn-secondary btn-sm"
              aria-label={`Edit ${note.title}`}
            >
              <Pencil size={13} aria-hidden="true" />
              Edit
            </Link>
            <button
              type="button"
              className="danger btn-sm"
              aria-label={`Delete ${note.title}`}
              onClick={() => onDelete(note.id)}
            >
              <Trash2 size={13} aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
