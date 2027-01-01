import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { MalhaGame } from "./components/malha-game";

const root = document.getElementById("root");
if (root) {
  createRoot(root).render(
    <StrictMode>
      <MalhaGame />
    </StrictMode>,
  );
}
