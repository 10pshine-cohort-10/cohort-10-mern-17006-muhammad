import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check } from "lucide-react";
import client, { getErrorMessage } from "../api/client";
import RichTextEditor from "../components/RichTextEditor";
import { useOptionalAuth } from "../context/AuthContext";
import { SessionChangedError } from "../context/AuthErrors";
import type { NoteResponse } from "../types/note";
import { sanitize, trimTrailingEmptyParagraphs } from "../utils/html";

export default function NoteEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(Boolean(id));
  const [loadedNoteId, setLoadedNoteId] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isMountedRef = useRef(true);
  const authUserIdRef = useRef<string | null>(auth?.user?.id ?? null);
  const authTokenRef = useRef<string | null>(auth?.sessionToken ?? localStorage.getItem("token"));
  const initiatingSessionRef = useRef<{ userId: string | null; token: string | null } | null>({
    userId: auth?.user?.id ?? null,
    token: auth?.sessionToken ?? localStorage.getItem("token"),
  });

  useEffect(() => {
    authUserIdRef.current = auth?.user?.id ?? null;
    authTokenRef.current = auth?.sessionToken ?? localStorage.getItem("token");
  }, [auth?.user?.id, auth?.sessionToken]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    initiatingSessionRef.current = {
      userId: authUserIdRef.current,
      token: authTokenRef.current,
    };
    if (!id) {
      setTitle("");
      setContent("");
      setLoadedNoteId(null);
      setError("");
      return;
    }
    let active = true;
    setLoading(true);
    setError("");
    const loadHeaders = initiatingSessionRef.current.token
      ? { Authorization: `Bearer ${initiatingSessionRef.current.token}` }
      : undefined;
    client
      .get<NoteResponse>(`/notes/${id}`, loadHeaders ? { headers: loadHeaders } : undefined)
      .then(({ data }) => {
        if (!active) return;
        setTitle(data.note.title);
        setContent(trimTrailingEmptyParagraphs(sanitize(data.note.content)));
        setLoadedNoteId(id);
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

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    if (id && loadedNoteId !== id) return;
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    const initiating = initiatingSessionRef.current;
    const currentToken = localStorage.getItem("token");
    const currentUserId = auth?.user?.id ?? null;
    if (
      initiating &&
      (initiating.token !== currentToken ||
        (initiating.userId !== null && currentUserId !== initiating.userId))
    ) {
      setError(new SessionChangedError().message);
      return;
    }

    setSaving(true);
    setError("");
    try {
      const normalizedContent = trimTrailingEmptyParagraphs(content);
      setContent(normalizedContent);
      const body = { title: title.trim(), content: normalizedContent };
      const config = initiating?.token
        ? { headers: { Authorization: `Bearer ${initiating.token}` } }
        : undefined;
      if (id) await client.put(`/notes/${id}`, body, config);
      else await client.post("/notes", body, config);
      if (isMountedRef.current) void navigate("/");
    } catch (err) {
      if (isMountedRef.current) {
        setError(getErrorMessage(err));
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
        <Link to="/" className="btn-link btn-secondary btn-sm">
          <ArrowLeft size={15} aria-hidden="true" />
          All notes
        </Link>
        <h1>{id ? "Edit note" : "New note"}</h1>
        <p className="editor-kicker">Give this thought a title, then let it take shape.</p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <input
          type="text"
          className="title-input"
          placeholder="Note title"
          value={title}
          disabled={saving}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>

      <RichTextEditor value={content} onChange={setContent} disabled={saving} />

      <div className="editor-actions">
        <button
          type="button"
          className="secondary"
          onClick={() => navigate("/")}
        >
          Cancel
        </button>
        <button type="submit" disabled={saving || Boolean(id && loadedNoteId !== id)}>
          {!saving && <Check size={16} aria-hidden="true" />}
          {saving ? "Saving..." : "Save"}
        </button>
      </div>
    </form>
  );
}
