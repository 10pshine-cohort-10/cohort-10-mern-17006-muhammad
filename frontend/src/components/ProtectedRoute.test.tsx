import { render, screen, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import ProtectedRoute from "./ProtectedRoute";
import { useAuth } from "../context/AuthContext";

jest.mock("../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = jest.mocked(useAuth);

type AuthHookValue = ReturnType<typeof useAuth>;

const createAuthMock = (overrides: Partial<AuthHookValue> = {}): AuthHookValue => ({
  user: null,
  sessionToken: null,
  loading: false,
  sessionStatus: "unauthenticated",
  hasLoggedOut: false,
  retryRestore: jest.fn().mockResolvedValue(undefined),
  login: jest.fn().mockResolvedValue(true),
  signup: jest.fn().mockResolvedValue(true),
  logout: jest.fn(),
  ...overrides,
});

const renderAt = (): RenderResult =>
  render(
    <MemoryRouter initialEntries={["/secret"]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/secret" element={<p>Secret page</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );

describe("ProtectedRoute", () => {
  beforeEach(() => jest.clearAllMocks());

  test("redirects to login when not authenticated", () => {
    mockedUseAuth.mockReturnValue(createAuthMock());
    renderAt();
    expect(screen.getByText("Login page")).toBeInTheDocument();
  });

  test("renders the page when authenticated", () => {
    mockedUseAuth.mockReturnValue(
      createAuthMock({
        user: { id: "1", name: "Alice", email: "a@a.com" },
        sessionStatus: "authenticated",
      }),
    );
    renderAt();
    expect(screen.getByText("Secret page")).toBeInTheDocument();
  });

  test("shows a loading message while restoring the session", () => {
    mockedUseAuth.mockReturnValue(
      createAuthMock({ loading: true, sessionStatus: "loading" }),
    );
    renderAt();
    expect(screen.getByText(/loading/i)).toBeInTheDocument();
  });

  test("offers retry when session verification status is unknown", async () => {
    const retryRestore = jest.fn<Promise<void>, []>().mockResolvedValue();
    mockedUseAuth.mockReturnValue(
      createAuthMock({ sessionStatus: "unknown", retryRestore }),
    );
    renderAt();

    expect(screen.getByText(/unable to verify your session/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(retryRestore).toHaveBeenCalledTimes(1);
  });
});
