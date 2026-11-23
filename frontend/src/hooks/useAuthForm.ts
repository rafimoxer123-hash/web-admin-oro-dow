"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { authService } from "@/services/authService";
import { HOME_PATH, LOGIN_PATH } from "@/lib/auth";
import { validateLogin, validateLoginPengelola, validateRegister, type FieldErrors } from "@/lib/validators";
import type { AuthResult, LoginPayload, RegisterPayload } from "@/types";

/** Submit form auth: membaca FormData, memanggil service, lalu berpindah halaman bila berhasil. */
function useAuthForm<T>(parse: (data: FormData) => T, validate: (payload: T) => FieldErrors, submit: (payload: T) => Promise<AuthResult>, redirectTo: string | (() => string)) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [pending, setPending] = useState(false);

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const payload = parse(new FormData(e.currentTarget));
    const errors = validate(payload);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    setPending(true);
    const result = await submit(payload);
    setPending(false);
    if (!result.ok) return setError(result.message ?? "Terjadi kesalahan.");
    router.replace(typeof redirectTo === "function" ? redirectTo() : redirectTo);
    router.refresh();
  };

  return { onSubmit, error, fieldErrors, pending };
}

const text = (d: FormData, k: string) => String(d.get(k) ?? "").trim();

/** Tujuan setelah login: ?from= yang diisi proxy, hanya jika berupa path internal. */
function tujuanSetelahLogin() {
  const from = new URLSearchParams(window.location.search).get("from");
  return from && from.startsWith("/") && !from.startsWith("//") ? from : HOME_PATH;
}

export const useLoginForm = (portal: "pedagang" | "pengelola" = "pedagang") =>
  useAuthForm<LoginPayload>(
    (d) => ({ email: text(d, "email"), password: String(d.get("password") ?? ""), remember: d.get("remember") === "on", portal }),
    portal === "pengelola" ? validateLoginPengelola : validateLogin,
    authService.login,
    tujuanSetelahLogin,
  );

export const useRegisterForm = () =>
  useAuthForm<RegisterPayload>(
    (d) => ({ toko: text(d, "toko"), pemilik: text(d, "pemilik"), lapak: text(d, "lapak"), email: text(d, "email"), telepon: text(d, "telepon"), password: String(d.get("password") ?? "") }),
    validateRegister,
    authService.register,
    LOGIN_PATH,
  );
