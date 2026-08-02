const { execSync } = require('child_process');
const path = require('path');

// Set the environment variable directly in the process
process.env.DATABASE_URL = "postgresql://postgres:password@localhost:5432/milkvendor?schema=public";

console.log('Current working directory:', process.cwd());
console.log('DATABASE_URL is set to:', process.env.DATABASE_URL);

try {
  console.log('Running npx prisma generate...');
  execSync('npx prisma generate', { 
    stdio: 'inherit',
    env: process.env // Ensure all env vars are passed
  });
  console.log('Generation successful!');
} catch (error) {
  console.error('Generation failed:', error.message);
  process.exit(1);
}
