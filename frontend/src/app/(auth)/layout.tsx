import { AuthBrandPanel } from "./components/AuthBrandPanel";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[43%_57%]">
      <AuthBrandPanel />
      <div className="flex min-h-screen flex-col bg-white">{children}</div>
    </div>
  );
}
