export interface LoginPayload {
  email: string;
  password: string;
  remember: boolean;
  /** Portal tempat masuk; akun staf hanya diterima di "pengelola", pedagang hanya di "pedagang" */
  portal?: "pedagang" | "pengelola";
}

export interface RegisterPayload {
  toko: string;
  pemilik: string;
  lapak: string;
  email: string;
  telepon: string;
  password: string;
}

export interface AuthResult {
  ok: boolean;
  message?: string;
}
