import { createContext, useContext } from 'react'

export type RegistrationMode = 'ethereum' | 'solana'

export const RegistrationModeContext = createContext<RegistrationMode>('ethereum')

export function useRegistrationMode() {
  return useContext(RegistrationModeContext)
}
