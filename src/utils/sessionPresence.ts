/**
 * Whether this page load has seen a valid session. The API client asks it to
 * tell an expired session from a visitor who never logged in.
 */
let present = false;

export const setSessionPresent = (value: boolean): void => {
    present = value;
};

export const isSessionPresent = (): boolean => present;
