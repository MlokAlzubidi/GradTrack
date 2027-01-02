
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: {
    "Content-Type": "application/json",
  },
});

// Add JWT token to every request
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("gradtrack-token");

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // File uploads: with the default JSON header axios turns the form into JSON and
  // the file is lost. Without it, the browser sends multipart with the right boundary.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    config.headers.setContentType(false);
  }

  return config;
});

// Handle unauthorized responses
api.interceptors.response.use(
  (response) => response,

  (error) => {
    const status = error.response?.status;
    const requestUrl = (error.config?.url || "").split("?")[0];

    // Do not clear the session for expected authentication errors
    const excludedUrls = [
      "/auth/login",
      "/auth/register",
      "/users/me/password",
    ];

    const shouldExclude = excludedUrls.some(
      (url) => requestUrl === url || requestUrl.endsWith(url)
    );
    const requestToken = error.config?.headers?.Authorization?.replace(/^Bearer\s+/i, "");

    if (
      status === 401 &&
      !shouldExclude &&
      requestToken &&
      requestToken === sessionStorage.getItem("gradtrack-token")
    ) {
      window.dispatchEvent(new Event("gradtrack-session-invalid"));
    }

    return Promise.reject(error);
  }
);

export default api;
