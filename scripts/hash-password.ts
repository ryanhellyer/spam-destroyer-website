import { hashPassword } from '../server/plugins/auth/passwords.ts';

// Prints a bcrypt hash for ADMIN_PASSWORD_HASH in .env. Usage:
//   npm run password:hash -- "your-password"
const password = process.argv[2];

if (!password) {
    console.error('Usage: npm run password:hash -- "your-password"');
    process.exit(1);
}

if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
}

const rounds = Number(process.env.BCRYPT_ROUNDS ?? 12);

console.log(await hashPassword(password, rounds));
