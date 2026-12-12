import { PROFILE_ROOT_KEY } from '@/lib/query-roots'

export const PROFILE_KEYS = {
    all: PROFILE_ROOT_KEY,
    me: () => [...PROFILE_KEYS.all, 'me'] as const,
    preferences: () => [...PROFILE_KEYS.all, 'preferences'] as const,
}
