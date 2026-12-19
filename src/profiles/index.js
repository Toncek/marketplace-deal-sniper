import { smartphonesProfile } from './smartphones.js';
import { pcComponentsProfile } from './pc-components.js';
import { camerasProfile } from './cameras.js';
import { createCustomProfile, CUSTOM_TEMPLATES } from './custom.js';

export const DEFAULT_PROFILE_ID = 'smartphones';

export const PROFILE_LIST = [
    smartphonesProfile,
    pcComponentsProfile,
    camerasProfile,
    {
        ...createCustomProfile(),
        name: '🎯 Custom Rules (Any Item)',
    },
];

export const PROFILES = Object.fromEntries(
    PROFILE_LIST.map((profile) => [profile.id, profile])
);

/**
 * Look up a category profile by ID, falling back to the default profile.
 * @param {string} id
 * @param {object|null} [state=null]
 */
export function getProfile(id, state = null) {
    if (id === 'custom') {
        return createCustomProfile(state?.customRules);
    }
    return PROFILES[id] || PROFILES[DEFAULT_PROFILE_ID];
}

export {
    smartphonesProfile,
    pcComponentsProfile,
    camerasProfile,
    createCustomProfile,
    CUSTOM_TEMPLATES,
};
