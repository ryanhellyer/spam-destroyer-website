import { compare, hash } from 'bcryptjs';

// Laravel writes $2y$ hashes; bcryptjs expects $2a$. Same algorithm, different
// prefix, so normalising before the comparison preserves existing accounts.
const normalise = (hashValue: string): string =>
    hashValue.startsWith('$2y$') ? `$2a$${hashValue.slice(4)}` : hashValue;

export const verifyPassword = (password: string, passwordHash: string): Promise<boolean> =>
    compare(password, normalise(passwordHash));

export const hashPassword = (password: string, rounds: number): Promise<string> =>
    hash(password, rounds);
