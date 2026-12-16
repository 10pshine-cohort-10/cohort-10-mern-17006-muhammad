import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Check } from "lucide-react";
import client, { getErrorMessage } from "../api/client";
import RichTextEditor from "../components/RichTextEditor";
import type { NoteResponse } from "../types/note";
import { sanitize, trimTrailingEmptyParagraphs } from "../utils/html";

export default function NoteEditor() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(Boolean(id));
  const [loadedNoteId, setLoadedNoteId] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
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
    client
      .get<NoteResponse>(`/notes/${id}`)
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
    if (id && loadedNoteId !== id) return;
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const normalizedContent = trimTrailingEmptyParagraphs(content);
      setContent(normalizedContent);
      const body = { title: title.trim(), content: normalizedContent };
      if (id) await client.put(`/notes/${id}`, body);
      else await client.post("/notes", body);
      void navigate("/");
    } catch (err) {
      setError(getErrorMessage(err));
      setSaving(false);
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
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>

      <RichTextEditor value={content} onChange={setContent} />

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
