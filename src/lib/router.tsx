import { type ComponentType, lazy, type ReactNode, Suspense } from "react";
import { createBrowserRouter, type RouteObject } from "react-router-dom";
import { App } from "../App.tsx";
import { AppRouteError } from "../components/AppRouteError.tsx";
import { TodayPage } from "../pages/Today.tsx";
import { ROUTES } from "./routes.ts";
import { NotFound } from "./routing/NotFound.tsx";
import { RouteFallback } from "./routing/RouteFallback.tsx";

// Only „Heute" ships in the entry chunk; every other page is its own chunk.
// React.lazy behind a Suspense boundary inside the shell rather than a route
// `lazy`, so the shell keeps showing „Lade …" during the load instead of
// holding the previous page. The service worker precaches all chunks, so the
// pages still open offline.
function PageFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center text-sm text-fg-muted">
      Lade …
    </div>
  );
}

function lazyPage(load: () => Promise<ComponentType>): ReactNode {
  const Page = lazy(() => load().then((Component) => ({ default: Component })));
  return (
    <Suspense fallback={<PageFallback />}>
      <Page />
    </Suspense>
  );
}

const page = {
  mood: lazyPage(() => import("../pages/Mood.tsx").then((m) => m.MoodPage)),
  library: lazyPage(() => import("../pages/Library.tsx").then((m) => m.LibraryPage)),
  you: lazyPage(() => import("../pages/You.tsx").then((m) => m.YouPage)),
  habits: lazyPage(() => import("../pages/Habits.tsx").then((m) => m.HabitsPage)),
  all: lazyPage(() => import("../pages/All.tsx").then((m) => m.AllPage)),
  stats: lazyPage(() => import("../pages/Stats.tsx").then((m) => m.StatsPage)),
  settings: lazyPage(() => import("../pages/Settings.tsx").then((m) => m.SettingsPage)),
  newReminder: lazyPage(() => import("../pages/NewReminder.tsx").then((m) => m.NewReminderPage)),
  editReminder: lazyPage(() => import("../pages/EditReminder.tsx").then((m) => m.EditReminderPage)),
  reminderDetail: lazyPage(() =>
    import("../pages/ReminderDetail.tsx").then((m) => m.ReminderDetailPage),
  ),
  tools: lazyPage(() => import("../pages/Tools.tsx").then((m) => m.ToolsPage)),
  toolSession: lazyPage(() => import("../pages/ToolSession.tsx").then((m) => m.ToolSessionPage)),
};

/** Child paths are relative to the root route ("/"). */
const rel = (path: string) => path.replace(/^\//, "");

export const routes: RouteObject[] = [
  {
    // The root layout route: providers, bootstraps and the app shell around
    // every page (src/App.tsx).
    path: ROUTES.home,
    Component: App,
    ErrorBoundary: AppRouteError,
    HydrateFallback: RouteFallback,
    children: [
      {
        // A page error renders inside the shell, so the navigation keeps working.
        ErrorBoundary: AppRouteError,
        children: [
          { index: true, Component: TodayPage },
          { path: rel(ROUTES.mood), element: page.mood },
          { path: rel(ROUTES.library), element: page.library },
          { path: rel(ROUTES.you), element: page.you },
          { path: rel(ROUTES.habits), element: page.habits },
          { path: rel(ROUTES.all), element: page.all },
          { path: rel(ROUTES.stats), element: page.stats },
          { path: rel(ROUTES.settings), element: page.settings },
          { path: rel(ROUTES.newReminder), element: page.newReminder },
          { path: rel(ROUTES.editReminder), element: page.editReminder },
          { path: rel(ROUTES.reminderDetail), element: page.reminderDetail },
          { path: rel(ROUTES.tools), element: page.tools },
          { path: rel(ROUTES.toolSession), element: page.toolSession },
          { path: "*", Component: NotFound },
        ],
      },
    ],
  },
];

/** One router per page load (main.tsx); tests build their own from `routes`. */
export function createAppRouter() {
  return createBrowserRouter(routes);
}
