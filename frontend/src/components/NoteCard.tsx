import { Link } from "react-router-dom";
import type { Note } from "../types/note";
import { stripHtml } from "../utils/html";

interface NoteCardProps {
  note: Note;
  onDelete: (id: string) => void;
}

export default function NoteCard({ note, onDelete }: NoteCardProps) {
  const preview = stripHtml(note.content).slice(0, 140);

  return (
    <article className="card note-card">
      <div>
        <h3>{note.title}</h3>
        <p>{preview || <em>No content</em>}</p>
      </div>
      <div className="row space note-card-footer">
        <span className="muted">
          Updated {new Date(note.updatedAt).toLocaleString()}
        </span>
        <div className="row">
          <Link
            to={`/notes/${note.id}`}
            className="btn-link btn-secondary btn-sm"
          >
            Edit
          </Link>
          <button
            type="button"
            className="danger btn-sm"
            onClick={() => onDelete(note.id)}
          >
            Delete
          </button>
        </div>
      </div>
    </article>
  );
}
