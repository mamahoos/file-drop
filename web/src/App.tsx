import { BrowserRouter, Outlet, Route, Routes } from "react-router";
import { Button } from "@/components/ui/button";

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
  return (
    <div className="grid justify-items-center gap-6">
      <p className="hatch-line">File Drop hatch is on this origin.</p>
      <Button type="button" size="lg" className="min-h-11 px-4">
        Open hatch
      </Button>
    </div>
  );
}
