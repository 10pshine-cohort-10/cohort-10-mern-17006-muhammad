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

type ImportNote = Pick<Note, "title" | "content">;

function isImportNote(value: unknown): value is ImportNote {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  if (!("title" in value) || !("content" in value)) return false;
  return (
    typeof value.title === "string" &&
    value.title.trim().length > 0 &&
    value.title.trim().length <= 200 &&
    typeof value.content === "string"
  );
}

export default function Dashboard() {
  const [notes, setNotes] = useState<Note[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const [deleting, setDeleting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const latestRequest = useRef(0);

  const loadNotes = useCallback(async (search: string) => {
    const requestId = ++latestRequest.current;
    try {
      setError("");
      const { data } = await client.get<NotesResponse>("/notes", {
        params: search ? { q: search } : {},
      });
      if (requestId === latestRequest.current) setNotes(data.notes);
    } catch (err) {
      if (requestId === latestRequest.current) setError(getErrorMessage(err));
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadNotes(query), 300);
    return () => window.clearTimeout(timer);
  }, [query, loadNotes]);

  const handleDelete = (id: string) => {
    const note = notes.find((item) => item.id === id);
    if (!note) return;
    setDeleteError("");
    setNoteToDelete(note);
  };

  const confirmDelete = async () => {
    if (!noteToDelete || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await client.delete(`/notes/${noteToDelete.id}`);
      latestRequest.current += 1;
      setLoading(false);
      setNotes((previous) =>
        previous.filter((note) => note.id !== noteToDelete.id),
      );
      setNoteToDelete(null);
    } catch (err) {
      setDeleteError(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  useEffect(() => {
    if (!noteToDelete || deleting) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNoteToDelete(null);
        setDeleteError("");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [noteToDelete, deleting]);

  const cancelDelete = () => {
    setNoteToDelete(null);
    setDeleteError("");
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
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
      const candidates: unknown[] | undefined = Array.isArray(parsed)
        ? parsed
        : typeof parsed === "object" &&
            parsed !== null &&
            "notes" in parsed &&
            Array.isArray(parsed.notes)
          ? parsed.notes
          : undefined;
      if (!candidates) throw new Error("Import file must contain a notes array");
      if (!candidates.every(isImportNote)) {
        throw new Error("Import file contains an invalid note");
      }
      const payload: ImportNote[] = candidates.map(({ title, content }) => ({
        title: title.trim(),
        content,
      }));
      await client.post("/notes/import", { notes: payload });
      await loadNotes(query);
    } catch (err) {
      const message =
        err instanceof SyntaxError
          ? "Import file must contain valid JSON"
          : err instanceof Error &&
              (err.message === "Import file must contain a notes array" ||
                err.message === "Import file contains an invalid note")
            ? err.message
            : getErrorMessage(err);
      setError(message);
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
            {query.trim()
              ? "No notes found. Try a different search."
              : "No notes yet. Create your first note to get started."}
          </p>
        </div>
      ) : (
        <div className="notes-grid">
          {notes.map((note) => (
            <NoteCard key={note.id} note={note} onDelete={handleDelete} />
          ))}
        </div>
      )}
      {noteToDelete && (
        <div className="confirm-backdrop">
          <section
            className="card confirm-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-note-title"
            aria-describedby="delete-note-description"
          >
            <h2 id="delete-note-title">Delete note?</h2>
            <p id="delete-note-description">
              Are you sure you want to delete "{noteToDelete.title}"? This
              cannot be undone.
            </p>
            {deleteError && (
              <p role="alert" className="error">{deleteError}</p>
            )}
            <div className="confirm-actions">
              <button
                type="button"
                className="secondary"
                onClick={cancelDelete}
                disabled={deleting}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger"
                onClick={() => void confirmDelete()}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Delete note"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
