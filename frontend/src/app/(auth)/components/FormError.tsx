export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-50 px-4 py-3 text-sm text-danger">
      {message}
    </p>
  );
}
