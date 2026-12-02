import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('demo mode (real client module)', () => {
  it('is demo without env vars and has no client', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '')
    vi.resetModules()
    const mod = await import('./supabaseClient')
    expect(mod.isDemoMode()).toBe(true)
    expect(mod.supabase).toBeNull()
    const { useAuthStore } = await import('./useAuthStore')
    expect(useAuthStore.getState().phase).toBe('demo')
    await useAuthStore.getState().init()
    expect(useAuthStore.getState().phase).toBe('demo')
  })

  it('is not demo with both env vars', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'http://127.0.0.1:54321')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_x')
    vi.resetModules()
    const mod = await import('./supabaseClient')
    expect(mod.isDemoMode()).toBe(false)
    expect(mod.supabase).not.toBeNull()
  })
})
