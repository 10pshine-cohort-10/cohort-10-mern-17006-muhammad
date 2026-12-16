import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  FileText,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  UserRound,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import Brand from "./Brand";

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const handleLogout = () => {
    logout();
    void navigate("/login", { replace: true, state: null });
  };
  const displayName = user?.name ?? "Your profile";
  const initial = displayName.trim().charAt(0).toUpperCase() || "U";

  return (
    <div className={`app-shell${sidebarOpen ? "" : " sidebar-closed"}`}>
      <aside className="sidebar" id="app-sidebar">
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <Brand />
            <button
              type="button"
              className="sidebar-toggle"
              aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              aria-expanded={sidebarOpen}
              aria-controls="app-sidebar"
              title={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              onClick={() => setSidebarOpen((open) => !open)}
            >
              {sidebarOpen ? (
                <PanelLeftClose size={17} aria-hidden="true" />
              ) : (
                <PanelLeftOpen size={17} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
        <div className="sidebar-section">
          <p className="sidebar-label">Your space</p>
          <nav className="sidebar-nav" aria-label="Main navigation">
            <NavLink
              to="/"
              end
              className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}
              aria-label="All notes"
            >
              <FileText size={17} aria-hidden="true" />
              <span>All notes</span>
            </NavLink>
            <NavLink
              to="/profile"
              className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}
              aria-label="Profile"
            >
              <UserRound size={17} aria-hidden="true" />
              <span>Profile</span>
            </NavLink>
          </nav>
        </div>
        <div className="sidebar-bottom">
          <Link
            to="/profile"
            className="sidebar-user"
            aria-label={user?.name ? `${user.name} profile` : "Your profile"}
          >
            <span className="avatar" aria-hidden="true">{initial}</span>
            <span className="sidebar-user-copy">
              <strong>{displayName}</strong>
              <small>Personal space</small>
            </span>
          </Link>
          <button type="button" className="sidebar-logout" onClick={handleLogout} aria-label="Log out">
            <LogOut size={16} aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>
      <div className="app-main">
        <header className="workspace-topbar">
          <p className="workspace-context">
            <span className="workspace-status" aria-hidden="true" />
            Your personal workspace
          </p>
          <span className="workspace-date">A little space to think</span>
        </header>
        <main className="container">
          <Outlet key={user?.id ?? "anon"} />
        </main>
      </div>
    </div>
  );
}
