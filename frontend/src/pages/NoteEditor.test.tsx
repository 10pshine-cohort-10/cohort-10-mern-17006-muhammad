import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes, type NavigateOptions, type To } from "react-router-dom";
import NoteEditor from "./NoteEditor";
import { AuthProvider } from "../context/AuthContext";
import client from "../api/client";

const mockNavigate = jest.fn<void, [To, NavigateOptions?]>();

jest.mock("react-router-dom", () => ({
  ...jest.requireActual<typeof import("react-router-dom")>("react-router-dom"),
  useNavigate: () => mockNavigate,
}));

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn(), put: jest.fn() },
  getErrorMessage: (err: { message?: string; response?: { data?: { message?: string } } }): string =>
    err.response?.data?.message || err.message || "Something went wrong",
}));

type MockedClient = {
  get: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
  post: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
  put: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
};

const mockedClient = client as unknown as MockedClient;

describe("NoteEditor", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedClient.get.mockReset();
    mockedClient.post.mockReset();
    mockedClient.put.mockReset();
    mockNavigate.mockReset();
    localStorage.clear();
  });

  test("disables inputs while saving and does not redirect after unmount", async () => {
    let resolveSave!: (value: unknown) => void;
    mockedClient.post.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSave = resolve;
      }),
    );

    const { unmount } = render(
      <MemoryRouter initialEntries={["/notes/new"]}>
        <Routes>
          <Route path="/notes/new" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const titleInput = screen.getByPlaceholderText(/note title/i);
    await userEvent.type(titleInput, "Draft note");
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(titleInput).toBeDisabled();
    expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();

    unmount();
    resolveSave({ data: { status: "success" } });
    await Promise.resolve();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("preserves table rows and cells when editing and saving", async () => {
    mockedClient.get.mockResolvedValueOnce({
      data: {
        status: "success",
        note: {
          id: "n1",
          title: "Table note",
          content: "<table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Alice</td></tr></tbody></table>",
          createdAt: "2026-11-01T09:00:00Z",
          updatedAt: "2026-11-01T10:00:00Z",
        },
      },
    });
    mockedClient.put.mockResolvedValueOnce({ data: { status: "success" } });

    render(
      <MemoryRouter initialEntries={["/notes/n1"]}>
        <Routes>
          <Route path="/notes/:id" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue("Table note")).toBeInTheDocument();
    expect(screen.getByText("Name")).toBeInTheDocument();
    const cell = screen.getByText("Alice");
    expect(cell).toBeInTheDocument();

    const textbox = cell.closest('[contenteditable="true"]') as HTMLElement;
    expect(textbox).toBeInTheDocument();
    const originalElementFromPoint = document.elementFromPoint;
    const originalRangeGetClientRects = Range.prototype.getClientRects;
    const originalRangeGetBoundingClientRect = Range.prototype.getBoundingClientRect;
    const originalElementGetClientRects = Element.prototype.getClientRects;
    const emptyRectList = Object.assign([], { item: () => null }) as unknown as DOMRectList;
    const zeroRect = {
      top: 0,
      left: 0,
      bottom: 0,
      right: 0,
      width: 0,
      height: 0,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;

    document.elementFromPoint = () => cell;
    Range.prototype.getClientRects = () => emptyRectList;
    Range.prototype.getBoundingClientRect = () => zeroRect;
    Element.prototype.getClientRects = () => emptyRectList;
    try {
      textbox.focus();
      const textNode = cell.firstChild ?? cell;
      await act(async () => {
        textNode.textContent = "Alice Smith";
        await Promise.resolve();
      });

      await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
    } finally {
      document.elementFromPoint = originalElementFromPoint;
      Range.prototype.getClientRects = originalRangeGetClientRects;
      Range.prototype.getBoundingClientRect = originalRangeGetBoundingClientRect;
      Element.prototype.getClientRects = originalElementGetClientRects;
    }

    await waitFor(() => expect(mockedClient.put).toHaveBeenCalledTimes(1));
    const savedBody = mockedClient.put.mock.calls[0]?.[1] as { content: string };
    expect(savedBody.content).toContain("<table>");
    expect(savedBody.content).toContain("<tr>");
    expect(savedBody.content).toContain("<th>");
    expect(savedBody.content).toMatch(/<td>.*Alice Smith.*<\/td>/);
  });

  test("rejects save when another tab changed the session token", async () => {
    localStorage.setItem("token", "tok-a");
    mockedClient.post.mockResolvedValue({ data: { status: "success" } });

    render(
      <MemoryRouter initialEntries={["/notes/new"]}>
        <Routes>
          <Route path="/notes/new" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.type(screen.getByPlaceholderText(/note title/i), "Account A note");
    localStorage.setItem("token", "tok-b");
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/session changed/i);
    expect(mockedClient.post).not.toHaveBeenCalled();
  });

  test("scopes pending save to the initiating note ID and clears stale content on note switch", async () => {
    let resolvePutNote1!: (val: unknown) => void;
    mockedClient.get
      .mockResolvedValueOnce({
        data: {
          status: "success",
          note: {
            id: "n1",
            title: "Note One",
            content: "<p>Secret One</p>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          note: {
            id: "n2",
            title: "Note Two",
            content: "<p>Body Two</p>",
            createdAt: "2026-11-02T09:00:00Z",
            updatedAt: "2026-11-02T10:00:00Z",
          },
        },
      });
    mockedClient.put.mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePutNote1 = resolve;
      }),
    );

    render(
      <MemoryRouter initialEntries={["/notes/n1"]}>
        <Link to="/notes/n2">Switch to N2</Link>
        <Routes>
          <Route path="/notes/:id" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue("Note One")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(screen.getByRole("button", { name: /saving/i })).toBeDisabled();

    await userEvent.click(screen.getByRole("link", { name: "Switch to N2" }));
    expect(await screen.findByDisplayValue("Note Two")).toBeInTheDocument();
    expect(screen.queryByText("Secret One")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeEnabled();

    await act(async () => {
      resolvePutNote1({ data: { status: "success" } });
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  test("clears editor and rejects late load response when session switches", async () => {
    localStorage.setItem("token", "tok-a");
    let resolveNoteGet!: (val: unknown) => void;
    mockedClient.get
      .mockResolvedValueOnce({
        data: { user: { id: "u1", name: "Alice", email: "a@a.com" } },
      })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveNoteGet = resolve;
        }),
      )
      .mockResolvedValueOnce({
        data: { user: { id: "u2", name: "Bob", email: "b@b.com" } },
      })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          note: {
            id: "n1",
            title: "Bob Note",
            content: "<p>Bob body</p>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/notes/n1"]}>
          <Routes>
            <Route path="/notes/:id" element={<NoteEditor />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => expect(mockedClient.get).toHaveBeenCalledWith("/notes/n1", {
      headers: { Authorization: "Bearer tok-a" },
    }));

    act(() => {
      localStorage.setItem("token", "tok-b");
      window.dispatchEvent(new StorageEvent("storage", { key: "token", newValue: "tok-b" }));
    });

    await act(async () => {
      resolveNoteGet({
        data: {
          status: "success",
          note: {
            id: "n1",
            title: "Alice Secret",
            content: "<p>Alice private</p>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      });
    });

    expect(await screen.findByDisplayValue("Bob Note")).toBeInTheDocument();
    expect(screen.queryByDisplayValue("Alice Secret")).not.toBeInTheDocument();
    expect(screen.queryByText("Alice private")).not.toBeInTheDocument();
  });

  test("handles load error with retry, validates blank title, and displays save errors", async () => {
    mockedClient.get
      .mockRejectedValueOnce({ response: { data: { message: "Load failed" } } })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          note: {
            id: "n5",
            title: "Loaded Title",
            content: "<p>Initial</p>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      });
    mockedClient.put.mockRejectedValueOnce({ response: { data: { message: "Save failed" } } });

    render(
      <MemoryRouter initialEntries={["/notes/n5"]}>
        <Routes>
          <Route path="/notes/:id" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Load failed");
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));

    const titleInput = await screen.findByDisplayValue("Loaded Title");
    await userEvent.clear(titleInput);
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Title is required");

    await userEvent.type(titleInput, "Updated Title");
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
    expect(screen.getByRole("button", { name: /^save$/i })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(mockNavigate).toHaveBeenCalledWith("/");
  });

  test("sends loaded version on update and prompts reload on 409 conflict", async () => {
    mockedClient.get
      .mockResolvedValueOnce({
        data: {
          status: "success",
          note: {
            id: "n6",
            title: "Original",
            content: "<p>V1</p>",
            version: 1,
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          note: {
            id: "n6",
            title: "Remote Update",
            content: "<p>V2</p>",
            version: 2,
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:05:00Z",
          },
        },
      });
    const err409 = Object.assign(new Error("Conflict"), {
      isAxiosError: true,
      response: {
        status: 409,
        data: { message: "This note was updated elsewhere. Reload the latest version before saving." },
      },
    });
    mockedClient.put
      .mockRejectedValueOnce(err409)
      .mockResolvedValueOnce({ data: { status: "success" } });

    render(
      <MemoryRouter initialEntries={["/notes/n6"]}>
        <Routes>
          <Route path="/notes/:id" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const titleInput = await screen.findByDisplayValue("Original");
    await userEvent.type(titleInput, " Edit");
    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));

    expect(mockedClient.put).toHaveBeenNthCalledWith(
      1,
      "/notes/n6",
      { title: "Original Edit", content: "<p>V1</p>", version: 1 },
      undefined,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/updated elsewhere/i);
    expect(screen.getByRole("button", { name: /^save$/i })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: /reload latest/i }));
    expect(await screen.findByDisplayValue("Remote Update")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^save$/i })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: /^save$/i }));
    expect(mockedClient.put).toHaveBeenNthCalledWith(
      2,
      "/notes/n6",
      { title: "Remote Update", content: "<p>V2</p>", version: 2 },
      undefined,
    );
  });

  test("focuses the rich text editor when clicking anywhere in the editor body", async () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/notes/new"]}>
        <Routes>
          <Route path="/notes/new" element={<NoteEditor />} />
        </Routes>
      </MemoryRouter>,
    );

    const editorBody = container.querySelector(".editor-body") as HTMLElement;
    const tiptap = container.querySelector('.editor-body [contenteditable="true"]') as HTMLElement;
    expect(editorBody).toBeInTheDocument();
    expect(tiptap).toBeInTheDocument();
    expect(tiptap).not.toHaveFocus();

    await userEvent.click(editorBody);
    await waitFor(() => expect(tiptap).toHaveFocus());
  });
});
