import { Link } from "react-router-dom";
import { ArrowLeft, UserRound } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function Profile() {
  const { user } = useAuth();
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
          <span>Email address</span>
          <strong>{user?.email}</strong>
        </div>
      </div>
      <Link to="/" className="btn-link btn-secondary">
        <ArrowLeft size={16} aria-hidden="true" />
        Back to notes
      </Link>
    </section>
  );
}
