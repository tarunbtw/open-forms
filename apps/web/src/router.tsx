import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from "@tanstack/react-router";
import { Toaster } from "sonner";
import {
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignupPage,
} from "./pages/AuthPages";
import { DemoPage } from "./pages/DemoPage";
import { DocsPage } from "./pages/DocsPage";
import { LandingPage } from "./pages/LandingPage";
import { PricingPage } from "./pages/PricingPage";
import { ApiKeysPage } from "./pages/dashboard/ApiKeysPage";
import { BillingPage } from "./pages/dashboard/BillingPage";
import { DashboardLayout } from "./pages/dashboard/DashboardLayout";
import { FormDetailPage } from "./pages/dashboard/FormDetailPage";
import { FormsListPage, OverviewPage } from "./pages/dashboard/OverviewPage";

const rootRoute = createRootRoute({
  component: () => (
    <>
      <Outlet />
      <Toaster position="bottom-right" richColors />
    </>
  ),
});

const landingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: LandingPage,
});

const pricingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/pricing",
  component: PricingPage,
});

const docsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/docs",
  component: DocsPage,
});

const demoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/demo",
  component: DemoPage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/login",
  component: LoginPage,
});

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/signup",
  component: SignupPage,
});

const forgotRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/forgot-password",
  component: ForgotPasswordPage,
});

const resetRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/reset-password",
  component: ResetPasswordPage,
});

const dashboardRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/dashboard",
  component: DashboardLayout,
});

const overviewRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/",
  component: OverviewPage,
});

const formsRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/forms",
  component: FormsListPage,
});

const formDetailRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/forms/$formId",
  component: FormDetailPage,
});

const keysRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/keys",
  component: ApiKeysPage,
});

const billingRoute = createRoute({
  getParentRoute: () => dashboardRoute,
  path: "/billing",
  component: BillingPage,
});

const routeTree = rootRoute.addChildren([
  landingRoute,
  pricingRoute,
  docsRoute,
  demoRoute,
  loginRoute,
  signupRoute,
  forgotRoute,
  resetRoute,
  dashboardRoute.addChildren([
    overviewRoute,
    formsRoute,
    formDetailRoute,
    keysRoute,
    billingRoute,
  ]),
]);

export const router = createRouter({
  routeTree,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
