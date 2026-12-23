import axios, { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from "axios";
import client, { getErrorMessage } from "./client";
import { SessionChangedError } from "../context/AuthErrors";

describe("api client", () => {
  const originalAdapter = client.defaults.adapter;

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    client.defaults.adapter = originalAdapter;
  });

  test("attaches bearer token from localStorage when Authorization is not pinned", async () => {
    localStorage.setItem("token", "tok-1");
    let capturedAuth: unknown;
    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      capturedAuth = config.headers.get("Authorization");
      return {
        data: { ok: true },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };

    const res = await client.get<{ ok: boolean }>("/notes");
    expect(res.data.ok).toBe(true);
    expect(capturedAuth).toBe("Bearer tok-1");
  });

  test("allows matching pinned Authorization and rejects mismatched pinned Authorization", async () => {
    localStorage.setItem("token", "tok-a");
    client.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: { ok: true },
      status: 200,
      statusText: "OK",
      headers: {},
      config,
    });

    await expect(
      client.get("/notes", { headers: { Authorization: "Bearer tok-a" } }),
    ).resolves.toMatchObject({ data: { ok: true } });

    localStorage.setItem("token", "tok-b");
    await expect(
      client.get("/notes", { headers: { Authorization: "Bearer tok-a" } }),
    ).rejects.toBeInstanceOf(SessionChangedError);
  });

  test("formats SessionChangedError, AxiosError, and unknown errors in getErrorMessage", () => {
    expect(getErrorMessage(new SessionChangedError())).toBe(
      "Your session changed in another tab. Please reload before continuing.",
    );

    const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
    const axiosErr = new AxiosError<{ message?: string }>(
      "Bad Request",
      "ERR_BAD_REQUEST",
      config,
      undefined,
      {
        data: { message: "Custom API error" },
        status: 400,
        statusText: "Bad Request",
        headers: {},
        config,
      },
    );
    expect(getErrorMessage(axiosErr)).toBe("Custom API error");
    expect(getErrorMessage(new Error("boom"))).toBe("Something went wrong");
    expect(axios.isAxiosError(axiosErr)).toBe(true);
  });
});
