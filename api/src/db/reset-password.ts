// npm run reset-password -- someone@example.com "new password"
import { hashPassword } from '../auth/password.js';
import { DbService } from './db.service.js';

const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 8) {
  console.error('Usage: npm run reset-password -- <email> "<new password, 8+ characters>"');
  process.exit(1);
}
const db = new DbService();
const row = await db.row('update jobfile.users set password_hash = $2 where lower(email) = lower($1) returning id', [email, await hashPassword(password)]);
console.log(row ? `Password changed for ${email}.` : `No account uses ${email}.`);
await db.pool.end();
