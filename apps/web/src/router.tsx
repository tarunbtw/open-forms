import {
  type RouteComponent,
  lazyRouteComponent,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { Toaster } from "sonner";
import { LandingPage, Missing } from "./pages/LandingPage";
import { Account } from "./pages/AuthPages";
const Project = lazyRouteComponent(() => import("./pages/Project"), "Project");
const Docs = lazyRouteComponent(() => import("./pages/Guide"), "Docs");
const Workspace = lazyRouteComponent(
  () => import("./pages/Workspace"),
  "Workspace",
);

const root = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <Toaster position="bottom-center" />
    </>
  ),
  notFoundComponent: Missing,
});
function page<T extends string>(path: T, component: RouteComponent) {
  return createRoute({ getParentRoute: () => root, path, component });
}
const tree = root.addChildren([
  page("/", LandingPage),
  page("/docs", Docs),
  page("/about", Project),
  page("/terms", Project),
  page("/privacy", Project),
  page("/security", Project),
  page("/license", Project),

  page("/demo", Workspace),
  page("/login", () => <Account mode="login" />),
  page("/signup", () => <Account mode="signup" />),
  page("/verify-email", () => <Account mode="verify" />),
  page("/forgot-password", () => <Account mode="forgot" />),
  page("/reset-password", () => <Account mode="reset" />),
  page("/dashboard", Workspace),
  page("/dashboard/new", Workspace),
  page("/dashboard/archived", Workspace),
  page("/dashboard/inbox", Workspace),
  page("/dashboard/forms", Workspace),
  page("/dashboard/forms/$formId", Workspace),
]);
export const router = createRouter({
  routeTree: tree,
  scrollRestoration: true,
});
