export default function Modal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="modal-backdrop fixed inset-0 z-[60] flex items-center justify-center bg-black/45 p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-panel flex max-h-[88vh] w-full max-w-[420px] flex-col rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-lift)]">
        <h3 className="flex-none font-display text-[17px] font-semibold">{title}</h3>
        <div className="mt-4 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
