export interface Credentials {
    email: string;
}

// Stored inside the signed session cookie. `v` fingerprints the current
// password hash so changing the env password invalidates existing sessions.
export interface SessionData extends Credentials {
    v: string;
}
