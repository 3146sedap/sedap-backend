import bcrypt from "bcryptjs";
import pkg from "@prisma/client";
import { DEFAULT_ROLE_PERMISSIONS } from "../src/config/permissions.js";

const { PrismaClient } = pkg;

const prisma = new PrismaClient();

async function main() {
  // 1. Seed system roles and permissions
  const roleDefinitions = [
    { key: "owner", name: "Owner", isSystem: true },
    { key: "manager", name: "Manager", isSystem: false },
    { key: "operator", name: "Operator", isSystem: false },
    { key: "chef", name: "Chef", isSystem: false },
    { key: "courier", name: "Courier", isSystem: false },
    { key: "customer", name: "Customer", isSystem: true },
  ];

  const rolesByKey = {};
  for (const def of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { key: def.key },
      update: { name: def.name, isSystem: def.isSystem },
      create: def,
    });
    rolesByKey[def.key] = role;

    const perms = DEFAULT_ROLE_PERMISSIONS[def.key] || [];
    for (const permission of perms) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permission: {
            roleId: role.id,
            permission,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permission,
        },
      });
    }
  }

  // 2. Seed demo users
  const demoPasswordHash = await bcrypt.hash("sedap123", 10);

  const demoUsers = [
    {
      name: "Sayfulloh Owner",
      email: "owner@sedap.uz",
      phone: "+998901000001",
      roleKey: "owner",
    },
    {
      name: "Xusan Manager",
      email: "manager@sedap.uz",
      phone: "+998901000002",
      roleKey: "manager",
    },
    {
      name: "Sarvar Operator",
      email: "operator@sedap.uz",
      phone: "+998901000003",
      roleKey: "operator",
    },
    {
      name: "Muhammadamin Chef",
      email: "chef@sedap.uz",
      phone: "+998901000004",
      roleKey: "chef",
    },
    {
      name: "Hasan Courier",
      email: "courier@sedap.uz",
      phone: "+998901000005",
      roleKey: "courier",
    },
    {
      name: "Jons Sena",
      email: "customer@sedap.uz",
      phone: "+998901000006",
      roleKey: "customer",
    },
  ];

  const usersByEmail = {};
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        name: u.name,
        email: u.email,
        phone: u.phone,
        passwordHash: demoPasswordHash,
        roleId: rolesByKey[u.roleKey].id,
      },
    });
    usersByEmail[u.email] = user;
  }

  // 3. Seed Categories & Foods (prices in whole so'm)
  const saladsCat = await prisma.category.upsert({
    where: { name: "Salads" },
    update: {},
    create: { name: "Salads", group: "food" },
  });

  const mainCat = await prisma.category.upsert({
    where: { name: "Main Course" },
    update: {},
    create: { name: "Main Course", group: "food" },
  });

  const drinksCat = await prisma.category.upsert({
    where: { name: "Fresh Drinks" },
    update: {},
    create: { name: "Fresh Drinks", group: "drink" },
  });

  let spicyTuna = await prisma.food.findFirst({
    where: { name: "Spicy Tuna Salad" },
  });
  if (!spicyTuna) {
    spicyTuna = await prisma.food.create({
      data: {
        name: "Spicy Tuna Salad",
        description: "Fresh seared tuna with spicy sesame dressing",
        ingredients: "Tuna, mixed greens, sesame oil, chili flakes",
        nutrition: "320 kcal",
        price: 45000,
        servings: 1,
        cookMinutes: 12,
        categoryId: saladsCat.id,
      },
    });
  }

  let chickenCurry = await prisma.food.findFirst({
    where: { name: "Chicken Curry Special" },
  });
  if (!chickenCurry) {
    chickenCurry = await prisma.food.create({
      data: {
        name: "Chicken Curry Special",
        description: "Aromatic slow-cooked chicken curry served with rice",
        ingredients: "Chicken breast, curry spices, coconut milk, basmati rice",
        nutrition: "540 kcal",
        price: 58000,
        servings: 1,
        cookMinutes: 20,
        categoryId: mainCat.id,
      },
    });
  }

  let watermelonJuice = await prisma.food.findFirst({
    where: { name: "Watermelon Juice with Ice" },
  });
  if (!watermelonJuice) {
    watermelonJuice = await prisma.food.create({
      data: {
        name: "Watermelon Juice with Ice",
        description: "Chilled fresh watermelon juice",
        ingredients: "Fresh watermelon, mint, ice",
        nutrition: "110 kcal",
        price: 22000,
        servings: 1,
        cookMinutes: 5,
        categoryId: drinksCat.id,
      },
    });
  }

  // 4. Seed sample delivered order & reviews if empty
  const existingOrders = await prisma.order.count();
  if (existingOrders === 0) {
    const customer = usersByEmail["customer@sedap.uz"];
    const courier = usersByEmail["courier@sedap.uz"];
    const manager = usersByEmail["manager@sedap.uz"];

    const itemsTotal = spicyTuna.price + watermelonJuice.price;
    const deliveryFee = 15000;
    const total = itemsTotal + deliveryFee;

    const deliveredOrder = await prisma.order.create({
      data: {
        customerId: customer.id,
        courierId: courier.id,
        status: "DELIVERED",
        address: "Tashkent, Yunusobod 4",
        phone: customer.phone || "+998901000006",
        itemsTotal,
        deliveryFee,
        total,
        paymentMethod: "CASH",
        items: {
          create: [
            {
              foodId: spicyTuna.id,
              name: spicyTuna.name,
              price: spicyTuna.price,
              quantity: 1,
            },
            {
              foodId: watermelonJuice.id,
              name: watermelonJuice.name,
              price: watermelonJuice.price,
              quantity: 1,
            },
          ],
        },
        history: {
          create: [
            { status: "NEW", changedById: customer.id },
            { status: "ACCEPTED", changedById: manager.id },
            { status: "ON_DELIVERY", changedById: courier.id },
            { status: "DELIVERED", changedById: courier.id },
          ],
        },
        transactions: {
          create: {
            type: "INCOME",
            status: "COMPLETED",
            amount: total,
            title: "Order payment",
            method: "CASH",
          },
        },
      },
    });

    await prisma.review.createMany({
      data: [
        {
          userId: customer.id,
          foodId: spicyTuna.id,
          orderId: deliveredOrder.id,
          rating: 5,
          text: "Very fresh ingredients and the spicy dressing balanced the tuna perfectly.",
          reply: "Thank you so much! Prepared fresh to order every day.",
        },
        {
          userId: customer.id,
          foodId: watermelonJuice.id,
          orderId: deliveredOrder.id,
          rating: 4,
          text: "Refreshing and natural taste without excessive sugar.",
        },
      ],
    });
  }

  console.log("Sedap seed completed.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
