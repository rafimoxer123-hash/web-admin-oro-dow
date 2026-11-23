"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { LOGIN_PATH } from "@/lib/auth";
import { authService } from "@/services/authService";

/** @param keLogin halaman tujuan setelah keluar (login pedagang, atau Portal Pengelola untuk staf) */
export function LogoutButton({ keLogin = LOGIN_PATH }: { keLogin?: string }) {
  const router = useRouter();

  const logout = async () => {
    const result = await authService.logout();
    router.replace(keLogin);
    router.refresh();
    if (!result.ok && result.message) window.alert(result.message);
  };

  return (
    <button onClick={logout} className="mt-6 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-white/70 hover:text-white">
      <LogOut size={18} /> Keluar Akun
    </button>
  );
}
