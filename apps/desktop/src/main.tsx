import "./styles.css";
import { Archive } from "@lifeline/sync-engine";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import { createFileUrls, database, files } from "./host";
import { applyTheme } from "./theme";

applyTheme();
const root = createRoot(document.getElementById("root") as HTMLElement);

try {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } = import.meta.env;
  const [archive, fileUrl] = await Promise.all([
    Archive.open({
      db: database,
      files,
      connectivity: {
        isOnline: () => navigator.onLine,
        subscribe(onChange) {
          addEventListener("online", onChange);
          addEventListener("offline", onChange);
          return () => {
            removeEventListener("online", onChange);
            removeEventListener("offline", onChange);
          };
        },
      },
      deviceName: "Windows computer",
      keepOriginals: true,
      builtInServer: url && key ? { url, key } : null,
    }),
    createFileUrls(),
  ]);
  root.render(
    <StrictMode>
      <App archive={archive} fileUrl={fileUrl} />
    </StrictMode>,
  );
} catch (error) {
  console.error(error);
  root.render(
    <main role="alert" className="mx-auto max-w-md px-6 py-24">
      <h1 className="font-display text-[42px] leading-tight">Your archive didn’t open</h1>
      <p className="mt-4 leading-relaxed">
        Nothing was changed. Restart Lifeline, and if this stays, restart the computer. The reason:
      </p>
      <p className="mt-3 font-mono text-sm break-words">{String(error)}</p>
    </main>,
  );
}
