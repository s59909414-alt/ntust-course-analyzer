const SENSITIVE_KEY_PARTS = [
  'authorization', 'cookie', 'token', 'secret', 'session', 'xsrf', 'csrf',
  'clearance', 'fingerprint', 'proof', 'nonce', 'refresh_token',
]

export function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[-\s]/g, '_')
  return SENSITIVE_KEY_PARTS.some(part => normalized.includes(part))
}

export function sanitizeExport<T>(value: T): T {
  if (Array.isArray(value)) return value.map(item => sanitizeExport(item)) as T
  if (value && typeof value === 'object') {
    const sanitized: Record<string, unknown> = {}
    for (const [key, nested] of Object.entries(value)) {
      if (!isSensitiveKey(key)) sanitized[key] = sanitizeExport(nested)
    }
    return sanitized as T
  }
  return value
}
