const prisma = require('./utils/prisma');

async function test() {
  try {
    const count = await prisma.user.count();
    console.log('User count:', count);
  } catch (err) {
    console.error('Test failed:', err);
  } finally {
    await prisma.$disconnect();
  }
}

test();
