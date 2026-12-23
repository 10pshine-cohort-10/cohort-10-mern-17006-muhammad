import axios, { type AxiosError } from "axios";
import { SessionChangedError } from "../context/AuthErrors";

const client = axios.create({ baseURL: "/api" });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  const pinnedAuthorization = config.headers.get("Authorization");
  if (typeof pinnedAuthorization === "string" && pinnedAuthorization.length > 0) {
    if (!token || pinnedAuthorization !== `Bearer ${token}`) {
      return Promise.reject(new SessionChangedError());
    }
    return config;
  }
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err: AxiosError<{ message?: string }>) => {
    const requestUrl = err.config?.url?.split("?")[0] ?? "";
    const requestAuthorization = err.config?.headers?.get("Authorization");
    const activeToken = localStorage.getItem("token");

    if (
      err.response?.status === 401 &&
      !requestUrl.endsWith("/auth/login") &&
      !requestUrl.endsWith("/auth/me") &&
      activeToken &&
      requestAuthorization === `Bearer ${activeToken}`
    ) {
      localStorage.removeItem("token");
      window.location.assign("/login");
    }
    return Promise.reject(err);
  },
);

export const getErrorMessage = (err: AxiosError<{ message?: string }> | unknown) => {
  if (err instanceof SessionChangedError) {
    return err.message;
  }
  if (axios.isAxiosError<{ message?: string }>(err)) {
    return err.response?.data?.message || "Something went wrong";
  }
  return "Something went wrong";
};

export default client;
