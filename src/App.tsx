import { isValidCode, normalizeCode } from "../shared/limits.ts";
import { usePath } from "./lib/router.tsx";
import { Join } from "./pages/Join.tsx";
import { Landing } from "./pages/Landing.tsx";
import { NewRoom } from "./pages/NewRoom.tsx";
import { NotFound } from "./pages/NotFound.tsx";
import { Screen } from "./pages/Screen.tsx";

/**
 * Routes
 *   /                 landing
 *   /new              create a room
 *   /r/:code          the shared screen
 *   /r/:code/join     the form people open on their phones
 */
export function App() {
  const path = usePath().replace(/\/+$/, "") || "/";

  if (path === "/") return <Landing />;
  if (path === "/new") return <NewRoom />;

  const match = /^\/r\/([^/]+)(\/join)?$/i.exec(path);
  if (match) {
    const code = normalizeCode(match[1]);
    if (!isValidCode(code)) return <NotFound reason="room" />;
    // Keyed by code so moving between rooms starts from a clean slate.
    return match[2] ? <Join key={code} code={code} /> : <Screen key={code} code={code} />;
  }

  return <NotFound reason="page" />;
}
