# ✂️ Bold Men's

> A modern, elegant, and fully responsive website for a premium men's barbershop, featuring dark mode, multilingual support, and smooth animations.

## ✨ Features

- 🎨 **Modern UI/UX** - Clean and sophisticated design with smooth animations using Framer Motion
- 🌓 **Dark/Light Mode** - Seamless theme switching with persistent user preferences
- 🌍 **Multilingual Support** - Built-in internationalization (i18n) for multiple languages
- 📱 **Fully Responsive** - Optimized for all devices from mobile to desktop
- ⚡ **Lightning Fast** - Built with Vite for optimal performance and instant HMR
- 🖼️ **Dynamic Gallery** - Showcase barbershop work with an interactive image gallery
- 👨‍💼 **Barber Profiles** - Dedicated section to highlight team members
- 💬 **Google Reviews Integration** - Display authentic customer testimonials
- 📞 **WhatsApp Integration** - Direct contact button for easy booking
- 🛍️ **Secret Collection Page** - Exclusive product showcase with modal views
- 🎯 **SEO Optimized** - Semantic HTML and optimized assets for better search rankings

## 🛠️ Tech Stack

- **Framework:** React 18.3
- **Build Tool:** Vite 7.3
- **Routing:** React Router DOM 7.18
- **Styling:** Tailwind CSS 3.4
- **Animations:** Framer Motion 12.43
- **Code Quality:** ESLint

## 📁 Project Structure

```
boldmens-salon/
├── src/
│   ├── components/      # Reusable UI components
│   ├── contexts/        # React Context providers (Theme, Language)
│   ├── pages/          # Page components
│   └── App.jsx         # Main application component
├── public/             # Static assets
└── package.json        # Project dependencies
```

## 🎨 Key Components

- **Navigation** - Responsive navbar with theme toggle and language selector
- **Hero** - Eye-catching landing section with call-to-action
- **Services** - Showcase of barbershop services
- **Barbers** - Team member profiles
- **Gallery** - Image gallery with lazy loading
- **GoogleReviews** - Customer testimonials integration
- **Footer** - Contact information and social links
- **SecretPage** - Bold Collection store (cart, SumUp checkout, pickup at the salon)

## 🛍️ Bold Collection store (SumUp)

The `/secret` page is a small store: customers fill a cart on the site, leave their name, email and phone, and pay on **SumUp's secure payment page** (card, Apple Pay, Google Pay). Orders are **picked up at the salon**. MB WAY is not available through SumUp online.

- The site talks to a small **PHP API** in `public/api/` (it ships inside the build as `/api/*.php` and runs on Hostinger's normal PHP hosting).
- **Prices and stock** live in a MySQL database; product names, sizes and photos live in `public/api/catalog-data.php` and `public/loja/`.
- The **SumUp secret key** stays in a private config file outside `public_html`; it never goes into the site code or this repository.
- When SumUp confirms a payment, the salon and the customer get an email; stock that is not paid within 30 minutes returns automatically.

Design: `docs/superpowers/specs/2026-12-03-sumup-store-design.md`

### One-time setup

**SumUp** (me.sumup.com)
1. Settings → For Developers → **API Keys** → create a key and copy it (it is shown only once).
2. Note your **merchant code**.
3. To test first, create a **sandbox** (Settings → For Developers → Sandboxes) and use its own key and merchant code. Test card: `4200 0000 0000 0091`, any future date, any CVV.

**Hostinger** (hPanel)
1. Databases → **MySQL** → create a database and a user; note name, user and password.
2. phpMyAdmin → select the database → **Import** → `public/api/schema.sql`.
3. In the `variants` table set **`price_cents`** (e.g. 25,00 € = `2500`) and **`quantity`** for each item you sell. Items left at `0` price are hidden.
   - `quantity` means **free to sell right now**. Units in open payments and units already paid but not yet collected are already taken out of it, so when you count the shelf, subtract the paid orders still waiting for pickup.
4. Emails → create a mailbox for sending (e.g. `loja@your-domain`).
5. File Manager → the folder **directly above** `public_html` → create **`boldmens-config.php`** from `public/api/config.example.php` with the SumUp key, merchant code, site URL, database details and the two email addresses.
   - `site_url` must be the exact address the site opens on (with or without `www`, always `https`); SumUp's payment notifications do not follow redirects.
6. Advanced → PHP Configuration → **PHP 8.1 or newer** (8.3 recommended).
7. Deploy the site build as usual; the `api/` and `loja/` folders go with it.
8. Check that the private files are protected: opening `https://your-domain/api/bootstrap.php` must show **403 Forbidden**.
9. Test with the SumUp **sandbox** key first (one paid order, one declined card, one abandoned payment), then switch to the live key.

Day to day: change prices and stock in phpMyAdmin (`variants`); see orders in the `orders` table and in your email. An order email that says **ATENÇÃO** means a payment arrived after its reservation had expired: check the stock of that item.

### Going live: the store switch

Until the stock is loaded and SumUp is configured, the store is **off** in the production build. `/secret` then shows the reel, the 3D band and "A coleção estará disponível em breve" with a WhatsApp button; the cart button, the cart drawer, the catalog request and the payment-return banner are all disabled.

When you are ready to sell:
1. Finish the one-time setup above (database with prices and stock, SumUp key, sandbox tests).
2. In `.env.production` change `VITE_STORE_ENABLED=false` to `VITE_STORE_ENABLED=true`.
3. Run `npm run build` and upload `dist/` as usual.

The value is baked into the build, so changing it always needs a new build. A build made without the variable keeps the store off. `npm run dev` has the store on (`.env.development`), and the tests too (`.env.test`).

### Local development

```bash
npm run dev
```

The store API runs in Docker against a SumUp simulator (Vite proxies `/api` to it):

```bash
npm run test:api
```

### Tests

```bash
npm test
```

## 🌐 Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## 📄 License

This project is private and proprietary.

## 👨‍💻 Author

Developed with 💈 for Bold Men's Salon

---

**Built with React + Vite**

This project uses [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react/README.md) with Babel for Fast Refresh.
