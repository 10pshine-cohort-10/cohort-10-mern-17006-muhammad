export interface Note {
  id: string;
  title: string;
  content: string;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface NotesResponse {
  status: "success";
  notes: Note[];
}

export interface NoteResponse {
  status: "success";
  note: Note;
}
