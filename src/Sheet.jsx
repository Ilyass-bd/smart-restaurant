import { useEffect, useRef } from 'react'

/** A bottom sheet. The browser's <dialog> handles focus, Escape and the backdrop. */
export default function Sheet({ title, closeLabel, onClose, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog.open) dialog.showModal()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet">
        <div className="sheet-top">
          <h2>{title}</h2>
          <button className="round" onClick={onClose} aria-label={closeLabel}>✕</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
