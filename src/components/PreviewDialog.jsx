import { useEffect, useRef } from "react";

export default function PreviewDialog({ label, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);
  return (
    <dialog ref={ref} className="studio-dialog" aria-label={label}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      {children}
    </dialog>
  );
}
