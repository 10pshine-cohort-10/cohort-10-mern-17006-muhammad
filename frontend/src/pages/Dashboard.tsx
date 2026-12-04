import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "react-router-dom";
import client, { getErrorMessage } from "../api/client";
import NoteCard from "../components/NoteCard";
import type { Note, NotesResponse } from "../types/note";

interface ExportResponse {
  status: "success";
  notes: Note[];
  complete: boolean;
}

export default function Dashboard() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadNotes = useCallback(async (search: string) => {
    try {
      setError("");
      const { data } = await client.get<NotesResponse>("/notes", {
        params: search ? { q: search } : {},
      });
      setNotes(data.notes);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadNotes(query), 300);
    return () => window.clearTimeout(timer);
  }, [query, loadNotes]);

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this note?")) return;
    try {
      await client.delete(`/notes/${id}`);
      setNotes((previous) => previous.filter((note) => note.id !== id));
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleExport = async () => {
    try {
      const { data } = await client.get<ExportResponse>("/notes/export");
      const exportNotes = data.notes.map(({ title, content, createdAt }) => ({
        title,
        content,
        createdAt,
      }));
      const blob = new Blob([JSON.stringify(exportNotes, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "notes-export.json";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      setError("");
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const payload = Array.isArray(parsed)
        ? parsed
        : typeof parsed === "object" &&
            parsed !== null &&
            "notes" in parsed &&
            Array.isArray(parsed.notes)
          ? parsed.notes
          : undefined;
      if (!payload) throw new Error("Import file must contain a notes array");
      await client.post("/notes/import", { notes: payload });
      await loadNotes(query);
    } catch (err) {
      setError(err instanceof Error ? err.message : getErrorMessage(err));
    } finally {
      event.target.value = "";
    }
  };

  return (
    <section>
      <div className="dashboard-header">
        <h1>My Notes</h1>
        <Link to="/notes/new" className="btn-link">
          + New Note
        </Link>
      </div>

      <div className="toolbar-bar">
        <input
          type="search"
          className="search-input"
          placeholder="Search notes..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="button" className="secondary" onClick={handleExport}>
          Export
        </button>
        <button
          type="button"
          className="secondary"
          onClick={() => fileInput.current?.click()}
        >
          Import
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json"
          onChange={handleImport}
          hidden
        />
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {loading ? (
        <p className="center">Loading...</p>
      ) : notes.length === 0 ? (
        <div className="card center">
          <p className="muted">
            No notes yet. Create your first note to get started.
          </p>
        </div>
      ) : (
        <div className="notes-grid">
          {notes.map((note) => (
            <NoteCard key={note.id} note={note} onDelete={handleDelete} />
          ))}
        </div>
      )}
    </section>
  );
}
