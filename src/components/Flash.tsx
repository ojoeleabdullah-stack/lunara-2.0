export function Flash({
  ok,
  error,
}: {
  ok?: string | string[];
  error?: string | string[];
}) {
  const okMessage = Array.isArray(ok) ? ok[0] : ok;
  const errorMessage = Array.isArray(error) ? error[0] : error;
  if (!okMessage && !errorMessage) return null;

  return (
    <div className="mb-5 space-y-2">
      {okMessage && (
        <div className="flex items-start gap-2 rounded-xl border border-lime/30 bg-lime/10 px-3.5 py-2.5 text-sm text-lime">
          <span aria-hidden className="mt-0.5 font-bold">✓</span>
          <span>{okMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div className="flex items-start gap-2 rounded-xl border border-red/30 bg-red/10 px-3.5 py-2.5 text-sm text-red">
          <span aria-hidden className="mt-0.5 font-bold">!</span>
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
