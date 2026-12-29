import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Answer } from "./Answer";
import { App } from "./App";
import { Crash } from "./Crash";
import { MARK } from "./link";
import "./style.css";

// Checked before anything else, so that a client's visit never touches a draft saved in this browser.
const answering = location.hash.startsWith(MARK);
addEventListener("hashchange", () => { if (answering || location.hash.startsWith(MARK)) location.reload(); });

createRoot(document.getElementById("root")!).render(<StrictMode><Crash>{answering ? <Answer /> : <App />}</Crash></StrictMode>);
