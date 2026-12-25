import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import type { Language } from '@/i18n/language'
import { apiClient, unwrap } from '@/lib/api-client'
import type { components } from '@/lib/api-types'

export type EmailSettings = components['schemas']['EmailSettingsRead']

export const emailSettingsQueryKey = ['email-settings'] as const

export function useEmailSettings() {
  return useQuery({
    queryKey: emailSettingsQueryKey,
    queryFn: () => unwrap(apiClient.GET('/api/v1/email-settings')),
    // The link in the email opens another tab, so look again when the person comes back to this one.
    refetchOnWindowFocus: 'always',
  })
}

export function useSetEmailEnabled(language: Language) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (isEnabled: boolean) =>
      unwrap(
        apiClient.PUT('/api/v1/email-settings', { body: { is_enabled: isEnabled, language } }),
      ),
    onSuccess: (settings) => {
      queryClient.setQueryData(emailSettingsQueryKey, settings)
    },
  })
}

export function useSetAiExplanations(language: Language) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (hasAiExplanations: boolean) =>
      unwrap(
        apiClient.PUT('/api/v1/email-settings', {
          body: { is_enabled: true, language, has_ai_explanations: hasAiExplanations },
        }),
      ),
    onSuccess: (settings) => {
      queryClient.setQueryData(emailSettingsQueryKey, settings)
    },
  })
}

export function useResendConfirmation() {
  return useMutation({
    mutationFn: () => unwrap(apiClient.POST('/api/v1/email-settings/confirmation')),
  })
}

/** Forget the loaded settings, so the Settings page shows what the link changed. */
function useForgetEmailSettings() {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: emailSettingsQueryKey })
}

export function useConfirmEmail() {
  const forgetSettings = useForgetEmailSettings()
  return useMutation({
    mutationFn: (token: string) =>
      unwrap(apiClient.POST('/api/v1/email-settings/confirm', { body: { token } })),
    onSuccess: forgetSettings,
  })
}

export function useUnsubscribe() {
  const forgetSettings = useForgetEmailSettings()
  return useMutation({
    mutationFn: (token: string) =>
      unwrap(
        apiClient.POST('/api/v1/email-settings/unsubscribe/{token}', {
          params: { path: { token } },
        }),
      ),
    onSuccess: forgetSettings,
  })
}
