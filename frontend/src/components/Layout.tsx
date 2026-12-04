import { Link, Outlet, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Brand from "./Brand";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true, state: null });
  };
  const displayName = user?.name ?? "Your profile";
  const initial = displayName.trim().charAt(0).toUpperCase() || "U";

  return (
    <>
      <header className="navbar">
        <Brand />
        <nav className="nav-actions">
          <Link to="/profile" className="nav-link">
            <span className="avatar" aria-hidden="true">{initial}</span>
            <span className="profile-name">{displayName}</span>
          </Link>
          <button type="button" className="secondary btn-sm" onClick={handleLogout}>
            <LogOut size={15} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </nav>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
