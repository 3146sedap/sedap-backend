# sedap-backend

Sedap API: baza, kirish, rollar va butun hisob-kitob. [Umumiy arxitektura](https://github.com/3146sedap)

> Bu loyiha rejasi. Kod hali yo'q, uni guruh o'zi yozadi.

**Stek:** Node.js 20+, Express 5, Prisma, SQLite, Zod, JWT, bcrypt.
**Port:** 4000.
SQLite alohida o'rnatilmaydi, baza bitta fayl. Keyin PostgreSQL'ga o'tish mumkin.

## Boshlash

```bash
git clone https://github.com/3146sedap/sedap-backend.git
cd sedap-backend
git checkout -b ism/vazifa
npm init -y
npm install express @prisma/client@6 zod jsonwebtoken bcryptjs cors dotenv
npm install -D prisma@6
npx prisma init --datasource-provider sqlite
```

Tartib: `auth` va `roles` → `categories` va `foods` → `orders` → qolgan modullar. Karkasni bir kishi yaratadi, qolganlar u `main` ga tushgandan keyin boshlaydi.

## Papkalar

```
prisma/
  schema.prisma      jadvallar
  seed.js            boshlang'ich rollar, demo hisoblar, menyu
src/
  server.js          serverni ishga tushiradi
  app.js             middleware va routerlar
  config/            .env qiymatlari, ruxsatlar ro'yxati
  lib/               prisma, xatolar, can()
  middleware/        requireAuth, requirePermission, validate, errorHandler
  modules/           har bir bo'lim alohida papka
    auth/  roles/  staff/  categories/  foods/  orders/
    reviews/  customers/  favorites/  analytics/  events/  chat/  wallet/
test/                API testlari
```

So'rov yo'li: `requireAuth` (kim?) → `requirePermission` (mumkinmi?) → `validate` (ma'lumot to'g'rimi?) → modul → javob.

## Baza

```mermaid
erDiagram
  Role ||--o{ RolePermission : "ruxsatlari"
  Role ||--o{ User : "egalari"
  User ||--o{ Order : "buyurtma beradi"
  Category ||--o{ Food : "taomlari"
  Order ||--|{ OrderItem : "tarkibi"
  Food |o--o{ OrderItem : "taom"
  Order ||--|{ OrderHistory : "holat tarixi"
  Order ||--o{ Transaction : "tushum"
  User ||--o{ Review : "yozadi"
  Food ||--o{ Review : "oladi"
  Order ||--o{ Review : "asosida"
  User ||--o{ Favorite : "sevimlilari"
  Food ||--o{ Favorite : "kimlarga yoqadi"
  User ||--o| Conversation : "chati"
  Conversation ||--o{ Message : "xabarlari"
  User ||--o{ Event : "yaratadi"
```

| Jadval | Asosiy maydonlar |
|---|---|
| Role | key, name, isSystem |
| RolePermission | roleId, permission |
| User | name, email (takrorlanmas), phone, passwordHash, avatarUrl, isActive, roleId |
| Category | name, group (`food` yoki `drink`) |
| Food | name, description, ingredients, nutrition, price, imageUrl, servings, cookMinutes, isAvailable, categoryId |
| Order | customerId, courierId, status, address, phone, note, itemsTotal, deliveryFee, total, paymentMethod |
| OrderItem | orderId, foodId, **name, price** (nusxa), quantity |
| OrderHistory | orderId, status, changedById, createdAt |
| Review | userId, foodId, orderId, rating 1-5, text, reply |
| Favorite | userId, foodId |
| Transaction | type (INCOME, EXPENSE, TOPUP, WITHDRAW), status, amount, title, method, orderId |
| Event | title, description, color, startAt, endAt, createdById |
| Conversation, Message | customerId; conversationId, senderId, text, readAt |

## Ruxsatlar

`+` ruxsat bor. `owner` da hammasi bor, `customer` da hech biri yo'q.

| Ruxsat | Ma'nosi | manager | operator | chef | courier |
|---|---|:-:|:-:|:-:|:-:|
| `admin.access` | Admin panelga kirish | + | + | + | + |
| `analytics.read` | Statistikani ko'rish | + | | | |
| `orders.read` | Barcha buyurtmalarni ko'rish | + | + | + | + |
| `orders.accept` | Buyurtmani qabul qilish | + | + | | |
| `orders.cook` | Tayyorlashni boshlash | + | | + | |
| `orders.deliver` | Yetkazib berish | + | | | + |
| `orders.cancel` | Bekor qilish | + | + | | |
| `foods.write` | Menyuni o'zgartirish | + | | + | |
| `customers.read` | Mijozlarni ko'rish | + | + | | |
| `customers.write` | Mijozni o'zgartirish | + | | | |
| `reviews.reply` | Sharhga javob berish | + | + | | |
| `calendar.read` | Kalendarni ko'rish | + | | | |
| `calendar.write` | Kalendarni o'zgartirish | + | | | |
| `chat.reply` | Mijoz bilan yozishish | + | + | | |
| `wallet.read` | Hamyonni ko'rish | + | | | |
| `wallet.write` | Kirim va chiqim yozish | + | | | |
| `staff.read` | Xodimlarni ko'rish | + | | | |
| `staff.write` | Xodim qo'shish, rol berish | + | | | |
| `roles.manage` | Rollarni boshqarish | | | | |

Bu boshlang'ich holat. Yangi **rol** admin panelda qo'shiladi. Yangi **ruxsat** esa kod bilan birga qo'shiladi: ro'yxatga yoziladi va kerakli manzilda tekshiriladi.

## API

Hammasi `/api` bilan boshlanadi. Token: `Authorization: Bearer ...`

| Metod va manzil | Nima qiladi | Kimga |
|---|---|---|
| POST `/auth/register` | Ro'yxatdan o'tish, rol har doim `customer` | hammaga |
| POST `/auth/login` | Kirish, `{ token, user }` | hammaga |
| GET, PATCH `/auth/me` | O'z ma'lumoti | kirganlarga |
| GET `/roles`, `/roles/permissions` | Rollar va ruxsatlar ro'yxati | `admin.access` |
| POST `/roles`, PATCH, DELETE `/roles/:id` | Rol qo'shish, o'zgartirish, o'chirish | `roles.manage` |
| GET `/staff` | Xodimlar | `staff.read` |
| POST `/staff`, PATCH `/staff/:id` | Xodim qo'shish, rol berish, bloklash | `staff.write` |
| GET `/categories` | Turkumlar | hammaga |
| POST `/categories`, DELETE `/categories/:id` | Turkumni o'zgartirish | `foods.write` |
| GET `/foods?search=&categoryId=&page=`, `/foods/:id` | Menyu | hammaga |
| POST `/foods`, PATCH, DELETE `/foods/:id` | Taomni o'zgartirish | `foods.write` |
| GET `/config` | Yetkazib berish narxi | hammaga |
| POST `/orders` | Buyurtma berish | kirganlarga |
| GET `/orders/my` | O'z buyurtmalari | kirganlarga |
| GET `/orders?status=&search=&page=` | Barcha buyurtmalar | `orders.read` |
| GET `/orders/:id` | Bitta buyurtma | egasi yoki `orders.read` |
| PATCH `/orders/:id/status` | Holatni o'zgartirish | holatga qarab `orders.*`, mijoz o'zinikini faqat `NEW` → `CANCELED` |
| GET `/reviews?foodId=` | Sharhlar | hammaga |
| POST `/reviews` | Sharh, faqat yetkazilgan buyurtmaga | buyurtma egasi |
| PATCH `/reviews/:id/reply` | Sharhga javob | `reviews.reply` |
| GET `/favorites`, POST, DELETE `/favorites/:foodId` | Sevimlilar | kirganlarga |
| GET `/customers`, `/customers/:id` | Mijozlar, xarajati va oxirgi buyurtmasi | `customers.read` |
| PATCH `/customers/:id` | Mijozni o'zgartirish yoki bloklash | `customers.write` |
| GET `/analytics/summary`, `/orders`, `/revenue`, `/top-foods` | Statistika, `?from=&to=` | `analytics.read` |
| GET `/events` | Kalendar | `calendar.read` |
| POST `/events`, PATCH, DELETE `/events/:id` | Tadbirni o'zgartirish | `calendar.write` |
| GET `/chat` | Barcha suhbatlar | `chat.reply` |
| GET, POST `/chat/:id/messages` | Xabarlar | suhbat egasi yoki `chat.reply` |
| GET, POST `/chat/my` | Mijozning o'z suhbati | kirganlarga |
| GET `/wallet/summary`, `/wallet/transactions` | Balans va to'lovlar | `wallet.read` |
| POST `/wallet/transactions` | Kirim yoki chiqim yozish | `wallet.write` |

Ro'yxat javobi: `{ items, total, page, limit }`. Har bir buyurtmada `nextStatuses` ham qaytadi: shu foydalanuvchi uni qaysi holatlarga o'tkaza oladi. Xato javobi: `{ error, details? }`.
Kodlar: 400 noto'g'ri ma'lumot, 401 kirilmagan, 403 ruxsat yo'q, 404 topilmadi, 409 ziddiyat.

## Buzilmaydigan qoidalar

1. **Narxni server hisoblaydi.** Brauzer faqat `foodId` va `quantity` yuboradi.
2. **Eski buyurtma o'zgarmaydi.** OrderItem taom nomi va narxini nusxalab oladi.
3. **Pul butun sonda, so'mda saqlanadi.** Kasr son ishlatilmaydi.
4. **Parol faqat bcrypt xeshi sifatida saqlanadi** va hech bir javobda qaytmaydi.
5. **Odam o'zida yo'q ruxsatni bera olmaydi.** O'z rolini ham o'zgartira olmaydi. `owner` va `customer` rollari o'chirilmaydi.
6. **Begona buyurtma 404 qaytaradi**, uning borligi bildirilmaydi.
7. **Ruxsat har so'rovda bazadan tekshiriladi.** Bloklangan xodimning eski tokeni darhol ishlamay qoladi.
8. **Kuryer o'zi biriktiriladi:** buyurtmani `ON_DELIVERY` ga o'tkazgan xodim `courierId` ga yoziladi.
9. **Buyurtma yetkazilganda** bitta tranzaksiyada holat o'zgaradi va hamyonga INCOME yoziladi.
