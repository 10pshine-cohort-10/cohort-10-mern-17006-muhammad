import { Link, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Layout() {
  const { user, logout } = useAuth();

  return (
    <>
      <header className="navbar">
        <Link to="/" className="brand">Notes</Link>
        <nav className="nav-actions">
          <Link to="/notes/new" className="btn-link btn-sm">+ New note</Link>
          <Link to="/profile" className="nav-link">{user?.name}</Link>
          <button type="button" className="secondary btn-sm" onClick={logout}>
            Log out
          </button>
        </nav>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
