import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router";
import { AuthProvider } from "@/auth/AuthProvider";
import { DropPage } from "@/pages/DropPage";
import { InvitePage } from "@/pages/InvitePage";
import { LibraryPage } from "@/pages/LibraryPage";
import { RequireAuth, RequireStaff } from "@/pages/RequireAuth";
import { StaffPage } from "@/pages/StaffPage";

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/invite/:token" element={<InvitePage />} />
            <Route element={<RequireAuth />}>
              <Route path="/" element={<DropPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route element={<RequireStaff />}>
                <Route path="/staff" element={<StaffPage />} />
                <Route path="/people" element={<Navigate to="/staff?view=people" replace />} />
                <Route path="/invites" element={<Navigate to="/staff?view=invites" replace />} />
                <Route path="/ops" element={<Navigate to="/staff?view=ops" replace />} />
                <Route path="/settings" element={<Navigate to="/staff?view=settings" replace />} />
              </Route>
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

function Shell() {
  return (
    <main id="main">
      <Outlet />
    </main>
  );
}
