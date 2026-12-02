require('dotenv').config();

if (!process.env.JWT_SECRET) {
  console.error('Missing required env var: JWT_SECRET (copy .env.example to .env)');
  process.exit(1);
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
  adminEmail: (process.env.ADMIN_EMAIL || '').toLowerCase(),
};
