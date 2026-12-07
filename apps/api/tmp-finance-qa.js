/* Temporary QA seeder for the teacher finance statement. Not committed. */
require("dotenv/config");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient({
  datasources: {
    db: { url: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL },
  },
});

const QA_PHONE = "01555550199";

async function main() {
  const cleanup = process.argv.includes("--cleanup");
  const user = await prisma.user.findFirst({ where: { phone: QA_PHONE } });
  if (!user) {
    console.log("QA user not found");
    return;
  }
  const tenantId = user.tenantId;

  if (cleanup) {
    await prisma.tenant.delete({ where: { id: tenantId } });
    console.log(JSON.stringify({ removedTenant: tenantId }));
    return;
  }

  const now = Date.now();
  const daysAgo = (days) => new Date(now - days * 86400000);
  const course1 = {
    resourceType: "course",
    resourceId: "qa-course-1",
    name: "العربية — تانية بكالوريا (ترم)",
  };
  const course2 = {
    resourceType: "course",
    resourceId: "qa-course-2",
    name: "العربية — أولى ثانوي (شهر)",
  };

  async function makePayment({ days, amount, course, status = "PAID", txn }) {
    const order = await prisma.order.create({
      data: {
        tenantId,
        userId: user.id,
        number: `QA-${txn}`,
        subtotalMinor: amount,
        totalMinor: amount,
        status: "CONFIRMED",
        createdAt: daysAgo(days),
      },
    });
    await prisma.orderItem.create({
      data: {
        tenantId,
        orderId: order.id,
        resourceType: course.resourceType,
        resourceId: course.resourceId,
        name: course.name,
        quantity: 1,
        unitPriceMinor: amount,
        totalMinor: amount,
      },
    });
    const payment = await prisma.payment.create({
      data: {
        tenantId,
        orderId: order.id,
        userId: user.id,
        provider: "paymob",
        paymentMethod: "CARD",
        status,
        amountMinor: amount,
        providerTransactionId: txn,
        createdAt: daysAgo(days),
        ...(status === "PAID" ? { confirmedAt: daysAgo(days) } : {}),
      },
    });
    if (status === "PAID") {
      await prisma.ledgerEntry.createMany({
        data: [
          {
            tenantId,
            paymentId: payment.id,
            orderId: order.id,
            accountCode: "PLATFORM_RECEIVABLE",
            entryType: "DEBIT",
            amountMinor: amount,
            currency: "EGP",
            reference: `payment:${payment.id}`,
            createdAt: daysAgo(days),
          },
          {
            tenantId,
            paymentId: payment.id,
            orderId: order.id,
            accountCode: "CUSTOMER_CLEARING",
            entryType: "CREDIT",
            amountMinor: amount,
            currency: "EGP",
            reference: `payment:${payment.id}`,
            createdAt: daysAgo(days),
          },
        ],
      });
    }
    return { order, payment };
  }

  const first = await makePayment({
    days: 5,
    amount: 80000n,
    course: course1,
    txn: "QA-TXN-1",
  });
  await makePayment({
    days: 25,
    amount: 45000n,
    course: course2,
    txn: "QA-TXN-2",
  });
  await makePayment({
    days: 1,
    amount: 30000n,
    course: course1,
    status: "PENDING",
    txn: "QA-TXN-3",
  });

  const refundAmount = 5000n;
  const refund = await prisma.refund.create({
    data: {
      tenantId,
      paymentId: first.payment.id,
      orderId: first.order.id,
      userId: user.id,
      requestedBy: user.id,
      amountMinor: refundAmount,
      reason: "طالب طلب استرداد جزء من الاشتراك",
      status: "SUCCEEDED",
      processedAt: daysAgo(2),
      createdAt: daysAgo(2),
    },
  });
  await prisma.ledgerEntry.createMany({
    data: [
      {
        tenantId,
        paymentId: first.payment.id,
        refundId: refund.id,
        orderId: first.order.id,
        accountCode: "PLATFORM_RECEIVABLE",
        entryType: "CREDIT",
        amountMinor: refundAmount,
        currency: "EGP",
        reference: `refund:${refund.id}`,
        createdAt: daysAgo(2),
      },
      {
        tenantId,
        paymentId: first.payment.id,
        refundId: refund.id,
        orderId: first.order.id,
        accountCode: "CUSTOMER_CLEARING",
        entryType: "DEBIT",
        amountMinor: refundAmount,
        currency: "EGP",
        reference: `refund:${refund.id}`,
        createdAt: daysAgo(2),
      },
    ],
  });

  const entries = await prisma.ledgerEntry.count({ where: { tenantId } });
  console.log(JSON.stringify({ tenantId, userId: user.id, entries }));
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
