import "./features/hero-hunt/party.css";
import { createBrowserRouter } from "react-router-dom";

import { Shell } from "./features/hero-hunt/components.jsx";
import {
  HomePage,
  PlaySetupPage,
  GamePage,
  ResultsPage,
  StatsPage,
  ProfilePage,
  LegacyRedirect,
} from "./features/hero-hunt/pages.jsx";

// Legacy source remains in the repository for staged migration. It is not
// imported into the new guest-first app or exposed through public routes.
export const router = createBrowserRouter([
  {
    element: <Shell />,
    children: [
      { path: "/", element: <HomePage /> },
      { path: "/play", element: <PlaySetupPage /> },
      { path: "/play/solo", element: <GamePage /> },
      { path: "/play/room", lazy: async () => ({ Component: (await import("./features/hero-hunt/PartyPage.jsx")).default }) },
      { path: "/play/audio", lazy: async () => ({ Component: (await import("./features/hero-hunt/AudioPage.jsx")).default }) },
      { path: "/results/:sessionId", element: <ResultsPage /> },
      { path: "/stats", element: <StatsPage /> },
      { path: "/profile", element: <ProfilePage /> },
      { path: "/heroes", lazy: async () => ({ Component: (await import("./features/hero-hunt/HeroLibraryPage.jsx")).default }) },
      { path: "*", element: <LegacyRedirect /> },
    ],
  },
]);
