import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  const { user, login, signup, logout } = useAuth();
  return (
    <div>
      <p data-testid="user">{user ? user.email : "none"}</p>
      <button type="button" onClick={() => void login("a@a.com", "pw").then(onResult)}>
        Login A
      </button>
      <button type="button" onClick={() => void login("b@b.com", "pw").then(onResult)}>
        Login B
      </button>
      <button type="button" onClick={() => void signup("A", "a@a.com", "pw").then(onResult)}>
        Signup A
      </button>
      <button type="button" onClick={logout}>
        Logout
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
});
