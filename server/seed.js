const prisma = require('./utils/prisma');
const bcrypt  = require('bcryptjs');

const DEFAULT_SETTINGS = [
  // RATES
  { key: 'milk_rate_fat',         value: '40.0',  category: 'RATES'   },
  { key: 'quality_bonus_per_fat', value: '5.0',   category: 'RATES'   },
  { key: 'fat_threshold',         value: '3.5',   category: 'RATES'   },
  { key: 'snf_threshold',         value: '8.0',   category: 'RATES'   },
  // SHIFTS
  { key: 'morning_shift_start',   value: '06:00', category: 'SHIFTS'  },
  { key: 'morning_shift_end',     value: '10:00', category: 'SHIFTS'  },
  { key: 'evening_shift_start',   value: '16:00', category: 'SHIFTS'  },
  { key: 'evening_shift_end',     value: '20:00', category: 'SHIFTS'  },
  // COMPANY
  { key: 'company_name',          value: "Vendor's Dairy",  category: 'COMPANY' },
  { key: 'company_address',       value: 'Bengaluru, Karnataka', category: 'COMPANY' },
  { key: 'company_phone',         value: '+91-9876543210', category: 'COMPANY' },
  { key: 'gst_number',            value: 'GST123456789',  category: 'COMPANY' },
  // MCU
  { key: 'mcu_ip',                value: '192.168.1.100', category: 'MCU' },
  { key: 'mcu_port',              value: '9999',           category: 'MCU' },
  { key: 'mcu_enabled',           value: 'false',          category: 'MCU' },
  // PAYMENT
  { key: 'payment_cycle',         value: 'MONTHLY',        category: 'PAYMENT' },
  { key: 'min_quantity',          value: '0',              category: 'PAYMENT' },
];

async function main() {
  const hashed = await bcrypt.hash('password123', 10);

  // Admin
  const admin = await prisma.user.upsert({
    where: { userId: 'admin01' },
    update: { password: hashed },
    create: { userId: 'admin01', name: 'System Admin', password: hashed, role: 'ADMIN' },
  });

  // Supervisors
  const sup1 = await prisma.user.upsert({
    where: { userId: 'sup01' },
    update: { password: hashed },
    create: { userId: 'sup01', name: 'Ravi Supervisor', password: hashed, role: 'SUPERVISOR', contact: '9876543210' },
  });
  const sup2 = await prisma.user.upsert({
    where: { userId: 'sup02' },
    update: { password: hashed },
    create: { userId: 'sup02', name: 'Priya Supervisor', password: hashed, role: 'SUPERVISOR', contact: '9876543211' },
  });

  // Routes
  const routeA = await prisma.route.upsert({
    where: { name: 'Route A-1' },
    update: { supervisorId: sup1.id },
    create: { name: 'Route A-1', supervisorId: sup1.id },
  });
  const routeB = await prisma.route.upsert({
    where: { name: 'Route B-2' },
    update: { supervisorId: sup2.id },
    create: { name: 'Route B-2', supervisorId: sup2.id },
  });

  // Vendors
  const vend1 = await prisma.user.upsert({
    where: { userId: 'vend01' },
    update: { password: hashed, passwordChanged: false },
    create: { userId: 'vend01', name: 'Ramesh Kumar',  password: hashed, role: 'VENDOR', routeId: routeA.id, contact: '9111111111' },
  });
  const vend2 = await prisma.user.upsert({
    where: { userId: 'vend02' },
    update: { password: hashed, passwordChanged: false },
    create: { userId: 'vend02', name: 'Suresh Patel',  password: hashed, role: 'VENDOR', routeId: routeA.id, contact: '9222222222' },
  });
  const vend3 = await prisma.user.upsert({
    where: { userId: 'vend03' },
    update: { password: hashed, passwordChanged: false },
    create: { userId: 'vend03', name: 'Meena Devi',    password: hashed, role: 'VENDOR', routeId: routeB.id, contact: '9333333333' },
  });

  // Sample daily records (last 5 days)
  const vendors = [vend1, vend2, vend3];
  const shifts  = ['MORNING', 'EVENING'];
  for (let daysAgo = 0; daysAgo < 5; daysAgo++) {
    const date = new Date(); date.setDate(date.getDate() - daysAgo);
    for (const vendor of vendors) {
      for (const shift of shifts) {
        const quantity = +(Math.random() * 10 + 5).toFixed(2);
        const fat      = +(Math.random() * 1.5 + 3.0).toFixed(2);
        const snf      = +(Math.random() * 1.0 + 8.0).toFixed(2);
        const bonus    = fat > 3.5 ? (fat - 3.5) * 5.0 : 0;
        await prisma.dailyRecord.create({
          data: {
            vendorId: vendor.id,
            quantity, fat, snf, shift,
            baseRate: 40.0,
            qualityBonus: bonus,
            totalPrice: quantity * (40.0 + bonus),
            date,
          },
        });
      }
    }
  }

  // System settings
  for (const s of DEFAULT_SETTINGS) {
    await prisma.systemSettings.upsert({
      where: { key: s.key },
      update: { value: s.value },
      create: s,
    });
  }

  console.log('✅ Seeding complete!');
  console.log(`   Admin:       admin01 / password123`);
  console.log(`   Supervisors: sup01, sup02 / password123`);
  console.log(`   Vendors:     vend01, vend02, vend03 / password123`);
}

main()
  .catch(e => { console.error('Seed error:', e); process.exit(1); })
  .finally(() => prisma.$disconnect());

