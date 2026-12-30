
import {
  DEMO_SUPERVISOR_SESSION_KEY,
  getDemoSupervisorSession,
} from "./demoSupervisors.js";
import { DEMO_MODE_ENABLED } from "../config/demoMode.js";

export const SUPERVISOR_SESSION_KEY = "gradtrack-current-supervisor";

export function getSupervisorSession() {
  // جلسات الديمو القديمة ما بنرجّعها إلا إذا وضع الديمو مفعّل.
  const demoSupervisor = DEMO_MODE_ENABLED ? getDemoSupervisorSession() : null;
  if (demoSupervisor) return demoSupervisor;

  try {
    const savedSession = sessionStorage.getItem(
      SUPERVISOR_SESSION_KEY
    );

    if (!savedSession) {
      return null;
    }

    const supervisor = JSON.parse(savedSession);

    if (supervisor?.role !== "supervisor") return null;

    // حساب الديمو موقوف هالفترة؛ بدنا توكن للحسابات الحقيقية.
    if (
      !DEMO_MODE_ENABLED &&
      (supervisor.isDemo === true || !sessionStorage.getItem("gradtrack-token"))
    ) {
      return null;
    }

    return supervisor;
  } catch {
    return null;
  }
}

export function clearSupervisorSession() {
  try {
    sessionStorage.removeItem(SUPERVISOR_SESSION_KEY);
    sessionStorage.removeItem(DEMO_SUPERVISOR_SESSION_KEY);
  } catch {
    // Ignore storage errors in this frontend demo.
  }
}
