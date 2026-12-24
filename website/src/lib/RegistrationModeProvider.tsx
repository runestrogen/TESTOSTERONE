import type { ReactNode } from 'react'
import {
  RegistrationModeContext,
  type RegistrationMode,
} from './registrationMode'

export default function RegistrationModeProvider({
  mode,
  children,
}: {
  mode: RegistrationMode
  children: ReactNode
}) {
  return (
    <RegistrationModeContext.Provider value={mode}>
      {children}
    </RegistrationModeContext.Provider>
  )
}
