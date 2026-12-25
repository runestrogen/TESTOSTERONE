const GENERIC_REGISTRATION_ERROR =
  'Registration could not be completed. Please try again.'

const PUBLIC_REGISTRATION_ERRORS = new Set([
  'This website is not permitted to register.',
  'Method not allowed.',
  'Request is too large.',
  'Invalid request body.',
  'Please enter a valid Solana wallet address.',
  'Please enter a valid X username.',
  'The submission link is too long.',
  'Please provide a valid X post link.',
  'Please complete the security verification.',
  'Registration is temporarily unavailable.',
  'Security verification is temporarily unavailable.',
  'Security verification failed. Please try again.',
  'Too many registration attempts. Please try again later.',
  'This wallet address has already registered.',
  'We could not complete your registration. Please try again.',
])

export function publicRegistrationError(value: unknown): string {
  return typeof value === 'string' && PUBLIC_REGISTRATION_ERRORS.has(value)
    ? value
    : GENERIC_REGISTRATION_ERROR
}
