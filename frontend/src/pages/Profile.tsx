import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, CalendarDays, LogOut, Mail, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Profile() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    void navigate("/login", { replace: true, state: null });
  };

  const parsedCreatedAt = user?.createdAt ? new Date(user.createdAt) : null;
  const memberSince =
    parsedCreatedAt && !Number.isNaN(parsedCreatedAt.getTime())
      ? parsedCreatedAt.toLocaleDateString()
      : "";

  return (
    <section className="card profile-card">
      <p className="eyebrow">Your account</p>
      <h1>Profile</h1>
      <div className="profile-details">
        <div className="profile-detail">
          <span><UserRound size={14} aria-hidden="true" /> Name</span>
          <strong>{user?.name}</strong>
        </div>
        <div className="profile-detail">
          <span><Mail size={14} aria-hidden="true" /> Email address</span>
          <strong>{user?.email}</strong>
        </div>
        <div className="profile-detail">
          <span><CalendarDays size={14} aria-hidden="true" /> Member since</span>
          <strong>{memberSince || "—"}</strong>
        </div>
      </div>
      <div className="profile-actions">
        <Link to="/" className="btn-link btn-secondary">
          <ArrowLeft size={16} aria-hidden="true" />
          Back to notes
        </Link>
        <button type="button" className="danger" onClick={handleLogout}>
          <LogOut size={16} aria-hidden="true" />
          Log out
        </button>
      </div>
    </section>
  );
}
