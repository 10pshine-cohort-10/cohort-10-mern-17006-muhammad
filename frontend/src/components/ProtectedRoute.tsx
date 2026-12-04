import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute() {
  const { user, loading, sessionStatus, hasLoggedOut, retryRestore } = useAuth();
  const location = useLocation();

  if (loading) return <p className="center">Loading...</p>;
  if (user) return <Outlet />;
  if (sessionStatus === "unknown") {
    return (
      <div className="center">
        <p>Unable to verify your session.</p>
        <button type="button" onClick={() => void retryRestore()}>Retry</button>
      </div>
    );
  }
  return (
    <Navigate
      to="/login"
      state={hasLoggedOut ? null : { from: location }}
      replace
    />
  );
}
