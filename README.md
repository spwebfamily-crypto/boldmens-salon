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
- **SecretPage** - Bold Collection store (Shopify products, cart and checkout)

## 🛍️ Bold Collection store (Shopify)

The `/secret` page is a Shopify-backed store: products, sizes and stock come from Shopify, customers fill a cart on the site and pay on Shopify's checkout (card, Apple Pay, Google Pay, MB WAY) with pickup at the salon. The site only uses the **public Storefront API token**; no Admin or payment keys belong in this repository.

Design: `docs/superpowers/specs/2026-11-09-bold-collection-store-design.md`

### One-time Shopify setup (store owner)

1. Create the store. A free Shopify Partners development store is fine while building; switch to the **Basic** plan (or above) before launch.
2. Create a collection with the handle **`bold-collection`** and add the products to it. For every variant turn **Track quantity on** and **Continue selling when out of stock off**. A starting import file is in `docs/shopify/bold-collection-products.csv` (fill in prices and quantities, then upload each product's photos from `docs/shopify/photos/<handle>/` in their numbered order: the first photo is the card image and the second is shown on hover). Products import as **Draft**: set each one to **Active** when it is ready, or it will not appear on the site.
3. Settings → Shipping and delivery: enable **Local pickup** at Rua 9 de Abril, 99, Estoril and leave no shipping zones.
4. Install the **Headless** sales channel, create a storefront and copy its **public Storefront access token**. Enable the `unauthenticated_read_product_inventory` permission (the site needs it to cap quantities at the stock left). Then make the `bold-collection` collection and its products **available on the Headless channel** (product → Sales channels); otherwise the store shows "available soon" instead of products.
5. Install an MB WAY payment app (e.g. **Mollie MB Way**) and connect its account; enable card payments with Shopify Payments.
6. Install **Translate & Adapt**, publish EN, ES and RU, and translate product titles and descriptions.
7. Configure the two environment variables below.

### Environment variables

| Variable | Example |
|---|---|
| `VITE_SHOPIFY_STORE_DOMAIN` | `bold-collection.myshopify.com` |
| `VITE_SHOPIFY_STOREFRONT_TOKEN` | public Storefront access token |

- Local development: copy `.env.example` to `.env.local` and fill it in (`*.local` is git-ignored).
- Hostinger: add both variables to the build settings, then redeploy. Without them the store shows a message and a WhatsApp button instead of products.

### Tests

```bash
npm test
```

To check the Shopify queries against Shopify's public demo API (`mock.shop`, needs internet):

```bash
npm run test:contract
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
