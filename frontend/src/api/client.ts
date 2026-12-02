import axios, { type AxiosError } from "axios";

const client = axios.create({ baseURL: "/api" });

client.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

client.interceptors.response.use(
  (res) => res,
  (err: AxiosError<{ message?: string }>) => {
    if (err.response?.status === 401 && localStorage.getItem("token")) {
      localStorage.removeItem("token");
      window.location.assign("/login");
    }
    return Promise.reject(err);
  },
);

export const getErrorMessage = (err: AxiosError<{ message?: string }> | unknown) => {
  if (axios.isAxiosError<{ message?: string }>(err)) {
    return err.response?.data?.message || "Something went wrong";
  }
  return "Something went wrong";
};

export default client;
