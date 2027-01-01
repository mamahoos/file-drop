import { BrowserRouter, Outlet, Route, Routes } from "react-router";

export function App() {
  return (
    <BrowserRouter>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Routes>
        <Route element={<Shell />}>
          <Route path="*" element={<HatchHome />} />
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

function HatchHome() {
  return <p className="hatch-line">File Drop hatch is on this origin.</p>;
}
