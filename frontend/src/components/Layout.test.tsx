import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Layout from "./Layout";
import { useAuth } from "../context/AuthContext";

jest.mock("../context/AuthContext", () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = jest.mocked(useAuth);

describe("Layout", () => {
  test("provides accessible names for sidebar links even when collapsed", async () => {
    mockedUseAuth.mockReturnValue({
      user: { id: "1", name: "Alice", email: "a@a.com" },
      sessionToken: "tok",
      loading: false,
      sessionStatus: "authenticated",
      hasLoggedOut: false,
      retryRestore: jest.fn().mockResolvedValue(undefined),
      login: jest.fn().mockResolvedValue(true),
      signup: jest.fn().mockResolvedValue(true),
      logout: jest.fn(),
    });

    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<p>Dashboard</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("button", { name: /collapse sidebar/i }));

    expect(screen.getByRole("link", { name: "Notes home" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All notes" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Alice profile" })).toBeInTheDocument();
  });
});
