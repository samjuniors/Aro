export function removeProviderKeyRecords(directory: string, profileId: string): number
export const PROVIDER_KEY_DIRECTORY: string
export function providerKeyDirectoryExists(directory: string): boolean
export function providerKeyProfileId(profileHome: string): string
export function prepareProviderKeyProfilePurge(userData: string, profileHome: string): (response: {ok?: unknown; path?: unknown} | null) => number
