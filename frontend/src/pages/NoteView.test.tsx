import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import NoteView from "./NoteView";
import { AuthProvider } from "../context/AuthContext";
import client from "../api/client";

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
  getErrorMessage: (err: { message?: string; response?: { data?: { message?: string } } }): string =>
    err.response?.data?.message || err.message || "Something went wrong",
}));

type MockedClient = {
  get: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
};

const mockedClient = client as unknown as MockedClient;

describe("NoteView", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  test("clears displayed note and ignores late response when session switches", async () => {
    localStorage.setItem("token", "tok-a");
    let resolveLateNote!: (val: unknown) => void;
    mockedClient.get
      .mockResolvedValueOnce({
        data: { user: { id: "u1", name: "Alice", email: "a@a.com" } },
      })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveLateNote = resolve;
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
            title: "Bob View",
            content: "<p>Bob content</p>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      });

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/notes/n1/view"]}>
          <Routes>
            <Route path="/notes/:id/view" element={<NoteView />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(mockedClient.get).toHaveBeenCalledWith("/notes/n1", {
        headers: { Authorization: "Bearer tok-a" },
      }),
    );

    act(() => {
      localStorage.setItem("token", "tok-b");
      window.dispatchEvent(new StorageEvent("storage", { key: "token", newValue: "tok-b" }));
    });

    await act(async () => {
      resolveLateNote({
        data: {
          status: "success",
          note: {
            id: "n1",
            title: "Alice Private",
            content: "<p>Alice secret</p>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      });
    });

    expect(await screen.findByText("Bob View")).toBeInTheDocument();
    expect(screen.queryByText("Alice Private")).not.toBeInTheDocument();
    expect(screen.queryByText("Alice secret")).not.toBeInTheDocument();
  });

  test("shows error with retry recovery and renders sanitized note content", async () => {
    mockedClient.get
      .mockRejectedValueOnce({ response: { data: { message: "Note not found" } } })
      .mockResolvedValueOnce({
        data: {
          status: "success",
          note: {
            id: "n2",
            title: "Recovered Note",
            content: "<p>Safe body</p><script>alert(1)</script>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      });

    render(
      <MemoryRouter initialEntries={["/notes/n2/view"]}>
        <Routes>
          <Route path="/notes/:id/view" element={<NoteView />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Note not found");
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByRole("heading", { name: "Recovered Note" })).toBeInTheDocument();
    expect(screen.getByText("Safe body")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /edit/i })).toHaveAttribute("href", "/notes/n2");
  });

  test("reports session change when token changes mid-load", async () => {
    localStorage.setItem("token", "tok-a");
    let resolveNote!: (val: unknown) => void;
    mockedClient.get
      .mockResolvedValueOnce({
        data: { user: { id: "u1", name: "Alice", email: "a@a.com" } },
      })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveNote = resolve;
        }),
      );

    render(
      <AuthProvider>
        <MemoryRouter initialEntries={["/notes/n1/view"]}>
          <Routes>
            <Route path="/notes/:id/view" element={<NoteView />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );

    await waitFor(() => expect(mockedClient.get).toHaveBeenCalledTimes(2));
    localStorage.setItem("token", "tok-b");

    await act(async () => {
      resolveNote({
        data: {
          status: "success",
          note: {
            id: "n1",
            title: "Stale",
            content: "<p>Stale</p>",
            createdAt: "2026-11-01T09:00:00Z",
            updatedAt: "2026-11-01T10:00:00Z",
          },
        },
      });
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(/session changed/i);
  });
});
