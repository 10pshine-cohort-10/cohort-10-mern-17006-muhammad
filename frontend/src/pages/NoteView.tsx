import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, Pencil } from "lucide-react";
import client, { getErrorMessage } from "../api/client";
import type { NoteResponse } from "../types/note";
import { sanitize, trimTrailingEmptyParagraphs } from "../utils/html";

export default function NoteView() {
  const { id } = useParams<{ id: string }>();
  const [note, setNote] = useState<NoteResponse["note"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    setError("");
    client
      .get<NoteResponse>(`/notes/${id}`)
      .then(({ data }) => {
        if (active) setNote(data.note);
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, loadAttempt]);

  if (loading) return <p className="center">Loading note...</p>;
  if (error || !note) {
    return (
      <div className="card center">
        <p role="alert" className="error">{error || "Unable to load this note."}</p>
        <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
          Retry
        </button>
        <Link to="/" className="btn-link btn-secondary">
          Back to notes
        </Link>
      </div>
    );
  }

  return (
    <article className="card note-view">
      <header className="note-view-header">
        <Link to="/" className="btn-link btn-secondary">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to notes
        </Link>
        <Link to={`/notes/${note.id}`} className="btn-link btn-secondary">
          <Pencil size={15} aria-hidden="true" />
          Edit
        </Link>
        <h1>{note.title}</h1>
        <p className="muted">
          <CalendarDays size={14} aria-hidden="true" />
          Updated {new Date(note.updatedAt).toLocaleString()}
        </p>
      </header>
      <div
        className="note-view-content"
        dangerouslySetInnerHTML={{
          __html: trimTrailingEmptyParagraphs(sanitize(note.content)),
        }}
      />
    </article>
  );
}
