import { BrowserRouter, Outlet, Route, Routes } from "react-router";
import { DropPage } from "@/pages/DropPage";

export function App() {
  return (
    <BrowserRouter>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Routes>
        <Route element={<Shell />}>
          <Route path="*" element={<DropPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

function Shell() {
  return (
    <main id="main">
      <Outlet />
    </main>
  );
}
