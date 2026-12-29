import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'

export default function Protegida({ si, children }: { si: boolean; children: ReactNode }) {
  return si ? <>{children}</> : <Navigate to="/" replace />
}
