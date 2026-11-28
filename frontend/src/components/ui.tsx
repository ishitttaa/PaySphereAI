import { useEffect, useId, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { AlertCircle, Check, Circle, Clock, Copy, Info, Inbox, X } from 'lucide-react'
import { ApiError, errorMessage } from '../api/client'
import { statusName } from './format'

export function Button({ className, variant = 'primary', type = 'button', ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'quiet' | 'danger' }) {
  return <button {...props} type={type} className={`button button--${variant} ${className ?? ''}`} />
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

export function Badge({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'danger' | 'neutral' }) {
  return <span className={`badge badge--${tone}`}>{children}</span>
}

const tones = {
  success: ['CAPTURED', 'PAYMENT_CAPTURED', 'PROCESSED', 'ACTIVE', 'PAID'],
  warning: ['PENDING', 'PAYMENT_INITIATED', 'PAYMENT_EXPIRED', 'PROCESSING', 'AUTHORIZED', 'OPEN', 'MEDIUM'],
  danger: ['FAILED', 'PAYMENT_FAILED', 'SUSPENDED', 'HIGH', 'CRITICAL'],
  info: ['REFUNDED', 'PARTIALLY_REFUNDED', 'INFO', 'REVIEWED', 'CREATED'],
}

export function StatusPill({ status, label }: { status: string; label?: string }) {
  let tone = 'neutral'
  let Icon = Circle
  if (tones.success.includes(status)) { tone = 'success'; Icon = Check }
  if (tones.warning.includes(status)) { tone = 'warning'; Icon = Clock }
  if (tones.danger.includes(status)) { tone = 'danger'; Icon = AlertCircle }
  if (tones.info.includes(status)) { tone = 'info'; Icon = Info }
  return <span className={`badge badge--${tone} status-pill`}>
    <Icon size={13} aria-hidden="true" /> {label ?? statusName(status)}
  </span>
}

export function EmptyState({ title, detail }: { title: string; detail?: string }) {
  return <div className="empty-state">
    <Inbox size={25} aria-hidden="true" />
    <strong>{title}</strong>
    {detail && <p>{detail}</p>}
  </div>
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  return <div className="error-state" role="alert">
    <AlertCircle size={19} aria-hidden="true" />
    <div>
      <strong>{errorMessage(error)}</strong>
      {error instanceof ApiError && error.requestId && <small>Request ID {error.requestId}</small>}
    </div>
    {retry && <Button variant="secondary" onClick={retry}>Try again</Button>}
  </div>
}

export function Skeleton({ label = 'Loading records' }: { label?: string }) {
  return <div className="skeleton" role="status">
    <span className="sr-only">{label}</span>
    <span /><span /><span />
  </div>
}

export function CopyCode({ value }: { value: string }) {
  const [status, setStatus] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Copied')
    } catch {
      setStatus('Copy unavailable')
    }
  }

  return <span className="copy-code">
    <code title={value}>{value}</code>
    <button className="icon-button" type="button" onClick={() => void copy()} aria-label={`Copy ${value}`}>
      <Copy size={14} aria-hidden="true" />
    </button>
    <span className="sr-only" role="status">{status}</span>
  </span>
}

export function Modal({ title, children, onClose, className = '' }: {
  title: string; children: ReactNode; onClose: () => void; className?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const element = dialog.current
    const previous = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus()
    }
  }, [])

  return <dialog ref={dialog} className={`modal ${className}`} aria-labelledby={heading} onCancel={event => {
    event.preventDefault()
    onClose()
  }}>
    <div className="modal-heading">
      <h2 id={heading}>{title}</h2>
      <button className="icon-button" type="button" aria-label="Close dialog" onClick={onClose}>
        <X size={20} aria-hidden="true" />
      </button>
    </div>
    {children}
  </dialog>
}

export function Toast({ message, dismiss }: { message: string; dismiss: () => void }) {
  return <div className="toast-region" aria-live="polite">
    {message && <div className="toast">
      <Check size={17} aria-hidden="true" /><span>{message}</span>
      <button className="icon-button" type="button" onClick={dismiss} aria-label="Dismiss notification">
        <X size={16} aria-hidden="true" />
      </button>
    </div>}
  </div>
}
