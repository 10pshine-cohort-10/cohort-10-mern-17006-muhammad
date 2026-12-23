import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import { AuthProvider, useAuth } from "./AuthContext";
import client from "../api/client";

jest.mock("../api/client", () => ({
  __esModule: true,
  default: { get: jest.fn(), post: jest.fn() },
}));

type MockedClient = {
  get: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
  post: jest.Mock<Promise<unknown>, [string, ...unknown[]]>;
};

const mockedClient = client as unknown as MockedClient;

function Harness({ onResult }: { onResult: (value: boolean) => void }) {
  const { user, loading, sessionStatus, login, signup, logout, retryRestore } = useAuth();
  return (
    <div>
      <p data-testid="user">{user ? user.email : "none"}</p>
      <p data-testid="status">{`${loading}:${sessionStatus}`}</p>
      <button type="button" onClick={() => void login("a@a.com", "pw").then(onResult, () => {})}>
        Login A
      </button>
      <button type="button" onClick={() => void login("b@b.com", "pw").then(onResult, () => {})}>
        Login B
      </button>
      <button type="button" onClick={() => void signup("A", "a@a.com", "pw").then(onResult, () => {})}>
        Signup A
      </button>
      <button type="button" onClick={logout}>
        Logout
      </button>
      <button type="button" onClick={() => void retryRestore()}>
        Retry Restore
      </button>
    </div>
  );
}

describe("AuthContext", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
  });

  test("only the latest overlapping login attempt commits its session", async () => {
    let resolveFirst!: (val: unknown) => void;
    let resolveSecond!: (val: unknown) => void;
    mockedClient.post
      .mockReturnValueOnce(new Promise((resolve) => { resolveFirst = resolve; }))
      .mockReturnValueOnce(new Promise((resolve) => { resolveSecond = resolve; }));

    const results: boolean[] = [];
    render(
      <AuthProvider>
        <Harness onResult={(value) => results.push(value)} />
      </AuthProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Login A" }));
    await userEvent.click(screen.getByRole("button", { name: "Login B" }));

    await act(async () => {
      resolveSecond({
        data: { token: "tok-b", user: { id: "2", name: "B", email: "b@b.com" } },
      });
    });
    await act(async () => {
      resolveFirst({
        data: { token: "tok-a", user: { id: "1", name: "A", email: "a@a.com" } },
      });
    });

    await waitFor(() => expect(results).toEqual([true, false]));
    expect(screen.getByTestId("user")).toHaveTextContent("b@b.com");
    expect(localStorage.getItem("token")).toBe("tok-b");
  });

  test("logout invalidates pending signup auto-login and returns false", async () => {
    let resolveLogin!: (val: unknown) => void;
    mockedClient.post
      .mockResolvedValueOnce({ data: { status: "success" } })
      .mockReturnValueOnce(new Promise((resolve) => { resolveLogin = resolve; }));

    const results: boolean[] = [];
    render(
      <AuthProvider>
        <Harness onResult={(value) => results.push(value)} />
      </AuthProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Signup A" }));
    await waitFor(() => expect(mockedClient.post).toHaveBeenCalledTimes(2));

    await userEvent.click(screen.getByRole("button", { name: "Logout" }));
    await act(async () => {
      resolveLogin({
        data: { token: "tok-a", user: { id: "1", name: "A", email: "a@a.com" } },
      });
    });

    await waitFor(() => expect(results).toEqual([false]));
    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(localStorage.getItem("token")).toBeNull();
  });

  test("updates session when token is cleared in another tab", async () => {
    localStorage.setItem("token", "tok-a");
    mockedClient.get.mockResolvedValue({
      data: { user: { id: "1", name: "A", email: "a@a.com" } },
    });

    render(
      <AuthProvider>
        <Harness onResult={() => {}} />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("a@a.com"),
    );

    act(() => {
      localStorage.removeItem("token");
      window.dispatchEvent(new StorageEvent("storage", { key: "token", newValue: null }));
    });

    expect(screen.getByTestId("user")).toHaveTextContent("none");
  });

  test("rejected login and signup do not block pending session restoration or leave stale state", async () => {
    localStorage.setItem("token", "tok-restore");
    let resolveRestore!: (val: unknown) => void;
    mockedClient.get.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRestore = resolve;
      }),
    );
    mockedClient.post
      .mockRejectedValueOnce(new Error("Bad credentials"))
      .mockResolvedValueOnce({ data: { status: "success" } })
      .mockRejectedValueOnce(new Error("Auto-login failed"));

    render(
      <AuthProvider>
        <Harness onResult={() => {}} />
      </AuthProvider>,
    );

    expect(screen.getByTestId("status")).toHaveTextContent("true:loading");

    await userEvent.click(screen.getByRole("button", { name: "Login A" }));
    await userEvent.click(screen.getByRole("button", { name: "Signup A" }));
    expect(screen.getByTestId("status")).toHaveTextContent("true:loading");

    await act(async () => {
      resolveRestore({
        data: { user: { id: "9", name: "Restored", email: "restored@a.com" } },
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("false:authenticated"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("restored@a.com");
  });

  test("clears user and re-verifies when token is replaced in another tab", async () => {
    localStorage.setItem("token", "tok-a");
    let resolveSecondRestore!: (val: unknown) => void;
    mockedClient.get
      .mockResolvedValueOnce({
        data: { user: { id: "1", name: "A", email: "a@a.com" } },
      })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSecondRestore = resolve;
        }),
      );

    render(
      <AuthProvider>
        <Harness onResult={() => {}} />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("user")).toHaveTextContent("a@a.com"),
    );

    act(() => {
      localStorage.setItem("token", "tok-b");
      window.dispatchEvent(new StorageEvent("storage", { key: "token", newValue: "tok-b" }));
    });

    expect(screen.getByTestId("user")).toHaveTextContent("none");
    expect(screen.getByTestId("status")).toHaveTextContent("true:loading");

    await act(async () => {
      resolveSecondRestore({
        data: { user: { id: "2", name: "B", email: "b@b.com" } },
      });
    });

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("false:authenticated"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("b@b.com");
  });

  test("handles 401 session restore failure and inconclusive retryRestore recovery", async () => {
    localStorage.setItem("token", "tok-expired");
    const headers = new AxiosHeaders();
    const config = { headers } as InternalAxiosRequestConfig;
    const unauthorizedErr = new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
      data: { message: "Unauthorized" },
      status: 401,
      statusText: "Unauthorized",
      headers: {},
      config,
    });
    expect(axios.isAxiosError(unauthorizedErr)).toBe(true);

    mockedClient.get.mockRejectedValueOnce(unauthorizedErr);

    const { unmount } = render(
      <AuthProvider>
        <Harness onResult={() => {}} />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("false:unauthenticated"),
    );
    expect(localStorage.getItem("token")).toBeNull();
    unmount();

    localStorage.setItem("token", "tok-retry");
    mockedClient.get
      .mockRejectedValueOnce(new Error("Network timeout"))
      .mockResolvedValueOnce({
        data: { user: { id: "3", name: "C", email: "c@c.com" } },
      });

    render(
      <AuthProvider>
        <Harness onResult={() => {}} />
      </AuthProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("false:unknown"),
    );
    expect(localStorage.getItem("token")).toBe("tok-retry");

    await userEvent.click(screen.getByRole("button", { name: "Retry Restore" }));
    await waitFor(() =>
      expect(screen.getByTestId("status")).toHaveTextContent("false:authenticated"),
    );
    expect(screen.getByTestId("user")).toHaveTextContent("c@c.com");
  });
});
