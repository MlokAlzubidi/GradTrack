import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import "./index.css";
import App from "./App.jsx";
import { ensureDemoDataInitialized } from "./data/mockData";
import { DEMO_MODE_ENABLED } from "./config/demoMode.js";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";

// هاي تهيئة بيانات الديمو، موقفينها مؤقتًا.
if (DEMO_MODE_ENABLED) ensureDemoDataInitialized();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);
