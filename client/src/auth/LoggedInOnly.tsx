import { Navigate } from "react-router";
import { useAuth } from "./AuthContext";

export default function LoggedInOnly({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/" replace />;
  return <>{children}</>;
}