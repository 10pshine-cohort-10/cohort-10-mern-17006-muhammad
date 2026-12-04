import { Link } from "react-router-dom";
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
    <article className="card note-card">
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
          Updated {new Date(note.updatedAt).toLocaleString()}
        </Link>
        <div className="row">
          <Link
            to={`/notes/${note.id}`}
            className="btn-link btn-secondary btn-sm"
            aria-label={`Edit ${note.title}`}
          >
            Edit
          </Link>
          <button
            type="button"
            className="danger btn-sm"
            aria-label={`Delete ${note.title}`}
            onClick={() => onDelete(note.id)}
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
