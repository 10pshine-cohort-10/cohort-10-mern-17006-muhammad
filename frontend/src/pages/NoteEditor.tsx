import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { ArrowLeft, Check } from "lucide-react";
import client, { getErrorMessage } from "../api/client";
import RichTextEditor from "../components/RichTextEditor";
import { useOptionalAuth } from "../context/AuthContext";
import { SessionChangedError } from "../context/AuthErrors";
import {
  assertVerifiedSession,
  getAuthHeaders,
  getSessionKey,
  getSessionSnapshot,
  isSessionMatching,
  type SessionSnapshot,
} from "../context/sessionSnapshot";
import type { NoteResponse } from "../types/note";
import { sanitize, trimEdgeEmptyParagraphs } from "../utils/html";

export default function NoteEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(Boolean(id));
  const [loadedNoteId, setLoadedNoteId] = useState<string | null>(null);
  const [loadedVersion, setLoadedVersion] = useState<number | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const isMountedRef = useRef(true);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const activeRouteNoteIdRef = useRef<string | undefined>(id);
  const saveAttemptRef = useRef(0);
  const currentSession = getSessionSnapshot(auth);
  const sessionKey = getSessionKey(currentSession);
  const sessionRef = useRef<SessionSnapshot>(currentSession);
  const initiatingSessionRef = useRef<SessionSnapshot>(currentSession);

  useLayoutEffect(() => {
    activeRouteNoteIdRef.current = id;
    sessionRef.current = currentSession;
  });

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    saveAttemptRef.current += 1;
    setSaving(false);
    setConflict(false);
    setTitle("");
    setContent("");
    setLoadedNoteId(null);
    setLoadedVersion(null);
    setError("");

    const initiating = sessionRef.current;
    initiatingSessionRef.current = initiating;

    if (!id) {
      setLoading(false);
      return;
    }
    if (initiating.hasAuthProvider && !initiating.verified) {
      setLoading(auth?.sessionStatus === "loading");
      return;
    }

    let active = true;
    setLoading(true);
    const loadHeaders = getAuthHeaders(initiating.token);
    client
      .get<NoteResponse>(`/notes/${id}`, loadHeaders ? { headers: loadHeaders } : undefined)
      .then(({ data }) => {
        if (!active) return;
        if (!isSessionMatching(initiating, sessionRef.current)) {
          setError(new SessionChangedError().message);
          return;
        }
        setTitle(data.note.title);
        setContent(trimEdgeEmptyParagraphs(sanitize(data.note.content)));
        setLoadedVersion(typeof data.note.version === "number" ? data.note.version : 0);
        setLoadedNoteId(id);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof SessionChangedError || !isSessionMatching(initiating, sessionRef.current)) {
          setError(err instanceof SessionChangedError ? err.message : new SessionChangedError().message);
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

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving || conflict) return;
    if (id && loadedNoteId !== id) return;
    if (!title.trim()) {
      setError("Title is required");
      titleInputRef.current?.focus();
      if (typeof titleInputRef.current?.scrollIntoView === "function") {
        titleInputRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    const initiating = initiatingSessionRef.current;
    try {
      assertVerifiedSession(initiating, sessionRef.current);
    } catch (err) {
      setError(err instanceof SessionChangedError ? err.message : getErrorMessage(err));
      return;
    }

    const targetNoteId = id;
    const attemptId = ++saveAttemptRef.current;
    setSaving(true);
    setError("");
    try {
      const normalizedContent = trimEdgeEmptyParagraphs(content);
      setContent(normalizedContent);
      const headers = getAuthHeaders(initiating.token);
      const config = headers ? { headers } : undefined;
      if (targetNoteId) {
        await client.put(
          `/notes/${targetNoteId}`,
          { title: title.trim(), content: normalizedContent, version: loadedVersion ?? 0 },
          config,
        );
      } else {
        await client.post("/notes", { title: title.trim(), content: normalizedContent }, config);
      }
      if (
        isMountedRef.current &&
        saveAttemptRef.current === attemptId &&
        activeRouteNoteIdRef.current === targetNoteId
      ) {
        void navigate("/");
      }
    } catch (err) {
      if (
        isMountedRef.current &&
        saveAttemptRef.current === attemptId &&
        activeRouteNoteIdRef.current === targetNoteId
      ) {
        if (axios.isAxiosError(err) && err.response?.status === 409) {
          setConflict(true);
        }
        setError(err instanceof SessionChangedError ? err.message : getErrorMessage(err));
        setSaving(false);
      }
    }
  };

  if (id && loadedNoteId !== id) {
    if (loading) return <p className="center">Loading...</p>;
    return (
      <div className="card center">
        <p role="alert" className="error">{error || "Unable to load this note."}</p>
        <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>
          Retry
        </button>
        <button type="button" className="secondary" onClick={() => navigate("/")}>
          Cancel
        </button>
      </div>
    );
  }

  return (
    <form className="card editor-shell" onSubmit={handleSave}>
      <div className="editor-header">
        <div className="editor-topbar">
          <Link to="/" className="btn-link btn-secondary btn-sm">
            <ArrowLeft size={15} aria-hidden="true" />
            All notes
          </Link>
          <div className="editor-actions">
            <button
              type="button"
              className="secondary btn-sm"
              onClick={() => navigate("/")}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-sm"
              disabled={saving || conflict || Boolean(id && loadedNoteId !== id)}
            >
              {!saving && <Check size={15} aria-hidden="true" />}
              {saving ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
        <h1>{id ? "Edit note" : "New note"}</h1>
        <p className="editor-kicker">Give this thought a title, then let it take shape.</p>
        {conflict && id && (
          <div>
            <button
              type="button"
              className="secondary"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Reload latest
            </button>
          </div>
        )}
        <input
          ref={titleInputRef}
          type="text"
          className="title-input"
          placeholder="Note title"
          aria-invalid={Boolean(error && !title.trim())}
          value={title}
          disabled={saving}
          onChange={(event) => setTitle(event.target.value)}
        />
        {error && (
          <p role="alert" className="error editor-error">
            {error}
          </p>
        )}
      </div>

      <RichTextEditor value={content} onChange={setContent} disabled={saving} />
    </form>
  );
}
