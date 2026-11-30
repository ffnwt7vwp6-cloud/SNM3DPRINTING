import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export const AuthCallback = () => {
  const navigate = useNavigate();
  const { setUser } = useAuth();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;
    const sessionId = new URLSearchParams(window.location.hash.slice(1)).get("session_id");
    const next = sessionStorage.getItem("snm3d_after_login") || "/account";
    sessionStorage.removeItem("snm3d_after_login");
    window.history.replaceState(null, "", window.location.pathname);
    api.post("/auth/google/session", { session_id: sessionId })
      .then(({ data }) => {
        setUser(data);
        toast.success(`Welcome, ${data.name}`);
        navigate(next, { replace: true });
      })
      .catch(() => {
        toast.error("Google sign-in failed");
        navigate("/login", { replace: true });
      });
  }, [navigate, setUser]);

  return null;
};
