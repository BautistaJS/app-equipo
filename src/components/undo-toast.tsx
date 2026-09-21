export default function UndoToast({ label, onUndo }: { label: string | null; onUndo: () => void }) {
  if (!label) return null;
  return (
    <div className="fixed inset-x-0 bottom-24 z-50 md:bottom-5 flex justify-center px-4">
      <div className="modal-panel flex items-center gap-3 rounded-xl border border-line bg-surface px-4 py-2.5 shadow-[var(--shadow-lift)]">
        <span className="text-[13px]">{label}</span>
        <button onClick={onUndo} className="flex-none text-[13px] font-semibold text-accent">
          Deshacer
        </button>
      </div>
    </div>
  );
}
