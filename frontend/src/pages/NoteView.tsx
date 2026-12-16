import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, Pencil } from "lucide-react";
import client, { getErrorMessage } from "../api/client";
import { useOptionalAuth } from "../context/AuthContext";
import { SessionChangedError } from "../context/AuthErrors";
import {
  getAuthHeaders,
  getSessionKey,
  getSessionSnapshot,
  isSessionMatching,
  type SessionSnapshot,
} from "../context/sessionSnapshot";
import type { NoteResponse } from "../types/note";
import { sanitize, trimTrailingEmptyParagraphs } from "../utils/html";

export default function NoteView() {
  const { id } = useParams<{ id: string }>();
  const auth = useOptionalAuth();
  const [note, setNote] = useState<NoteResponse["note"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const currentSession = getSessionSnapshot(auth);
  const sessionKey = getSessionKey(currentSession);
  const sessionRef = useRef<SessionSnapshot>(currentSession);
  useLayoutEffect(() => {
    sessionRef.current = currentSession;
  });

  useEffect(() => {
    setNote(null);
    setError("");
    if (!id) {
      setLoading(false);
      return;
    }

    const initiating = sessionRef.current;
    if (initiating.hasAuthProvider && !initiating.verified) {
      setLoading(auth?.sessionStatus === "loading");
      return;
    }

    let active = true;
    setLoading(true);
    const headers = getAuthHeaders(initiating.token);
    client
      .get<NoteResponse>(`/notes/${id}`, headers ? { headers } : undefined)
      .then(({ data }) => {
        if (!active) return;
        if (!isSessionMatching(initiating, sessionRef.current)) {
          setNote(null);
          setError(new SessionChangedError().message);
          return;
        }
        setNote(data.note);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof SessionChangedError || !isSessionMatching(initiating, sessionRef.current)) {
          setError(
            err instanceof SessionChangedError ? err.message : new SessionChangedError().message,
          );
          return;
        }
        setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, loadAttempt, sessionKey, auth?.sessionStatus]);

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
