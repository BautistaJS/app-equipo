export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-surface-2 ${className}`} />;
}

/** Reemplaza al spinner genérico en cargas de página completa — imita la
 * forma real (tiles + una tarjeta) para que la pantalla no "salte" cuando
 * llegan los datos. */
export function PageSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(178px,1fr))] gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-line bg-surface p-4 px-[18px] shadow-[var(--shadow)]">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-3 h-7 w-24" />
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-line bg-surface p-[18px] shadow-[var(--shadow)]">
        <Skeleton className="mb-4 h-4 w-40" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}

/** Filas de "esqueleto" para meter dentro de un <tbody> mientras carga una tabla. */
export function TableRowsSkeleton({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} className="border-t border-line">
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} className="px-3.5 py-2.5">
              <Skeleton className="h-3.5 w-full max-w-[120px]" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
