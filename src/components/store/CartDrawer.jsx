import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useCart } from "../../contexts/CartContext";
import { useLanguage, useTranslation } from "../../contexts/LanguageContext";
import { isStoreEnabled } from "../../lib/features";
import { formatPrice } from "../../lib/storeMappers";
import { useDialog } from "../../hooks/useDialog";
import WhatsAppLink from "./WhatsAppLink";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^\+?[0-9 ()-]{6,25}$/; // same rule as the server

const input =
  "w-full rounded-2xl border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-orange-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white";

const pill =
  "flex h-8 w-8 items-center justify-center rounded-full border border-neutral-200 text-sm text-neutral-700 transition hover:border-orange-500 hover:text-orange-500 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-neutral-200 disabled:hover:text-neutral-700 dark:border-neutral-700 dark:text-neutral-300";

function CartDrawer() {
  const t = useTranslation();
  const { language } = useLanguage();
  const { cart, isOpen, close, updateLine, removeLine, checkout, busy, error } = useCart();
  const panelRef = useRef(null);
  const [customer, setCustomer] = useState({ name: "", email: "", phone: "" });
  const [showInvalid, setShowInvalid] = useState(false);
  const valid = customer.name.trim() !== "" && EMAIL.test(customer.email.trim()) && PHONE.test(customer.phone.trim());
  const field = (key) => ({
    value: customer[key],
    onChange: (e) => setCustomer((c) => ({ ...c, [key]: e.target.value })),
  });

  const submit = (e) => {
    e.preventDefault();
    if (!valid) {
      setShowInvalid(true);
      return;
    }
    setShowInvalid(false);
    checkout({ name: customer.name.trim(), email: customer.email.trim(), phone: customer.phone.trim() });
  };
  const storeOn = isStoreEnabled();
  // With the store off there is nothing to buy: the drawer must not trap focus or lock the page either.
  useDialog(isOpen && storeOn, close, panelRef);
  if (!storeOn) return null;

  const lines = cart?.lines ?? [];
  const warningCodes = cart?.warnings.map((w) => w.code) ?? [];
  const lowStock = warningCodes.includes("MERCHANDISE_NOT_ENOUGH_STOCK");
  const soldOutWhileAdding = warningCodes.includes("MERCHANDISE_OUT_OF_STOCK");

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label={t.store.cart}>
          <motion.div
            className="absolute inset-0 bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            aria-hidden="true"
          />
          <motion.aside
            ref={panelRef}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.25, ease: "easeOut" }}
            className="absolute inset-y-0 right-0 flex w-full flex-col border-l border-neutral-200 bg-white text-neutral-900 dark:border-neutral-800 dark:bg-neutral-950 dark:text-white sm:max-w-md"
          >
            <header className="flex items-center justify-between border-b border-neutral-200 px-6 py-5 dark:border-neutral-800">
              <h2 className="text-xs font-semibold uppercase tracking-[0.35em] text-neutral-900 dark:text-white">{t.store.cart}</h2>
              <button
                type="button"
                onClick={close}
                aria-label={t.close}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 text-neutral-600 transition hover:text-orange-500 dark:border-neutral-700 dark:text-neutral-300"
              >
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </header>

            <div className="flex-1 overflow-y-auto px-6 py-6">
              {lines.length === 0 ? (
                <p className="text-sm text-neutral-600 dark:text-neutral-400">{t.store.emptyCart}</p>
              ) : (
                <ul className="space-y-6">
                  {lines.map((l) => {
                    const atStock = l.quantityAvailable !== null && l.quantity >= l.quantityAvailable;
                    return (
                      <li key={l.id} className="flex gap-4">
                        <div className="h-20 w-16 flex-none overflow-hidden rounded-2xl bg-neutral-100 dark:bg-neutral-900">
                          {l.image && <img src={l.image.url} alt={l.image.alt} className="h-full w-full object-cover" />}
                        </div>
                        <div className="flex flex-1 flex-col gap-2">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-neutral-900 dark:text-white">{l.productName}</p>
                              {l.size && (
                                <p className="text-xs uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400">{l.size}</p>
                              )}
                            </div>
                            <p className="text-sm font-semibold text-neutral-900 dark:text-white">{formatPrice(l.linePrice, language)}</p>
                          </div>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                className={pill}
                                aria-label={t.store.decrease}
                                disabled={busy}
                                onClick={() => updateLine(l.id, l.quantity - 1)}
                              >
                                −
                              </button>
                              <span className="min-w-[1.5rem] text-center text-sm" aria-live="polite">
                                {l.quantity}
                              </span>
                              <button
                                type="button"
                                className={pill}
                                aria-label={t.store.increase}
                                disabled={busy || atStock}
                                onClick={() => updateLine(l.id, l.quantity + 1)}
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => removeLine(l.id)}
                              className="text-xs uppercase tracking-[0.2em] text-neutral-500 transition hover:text-orange-500 disabled:opacity-40 dark:text-neutral-400"
                            >
                              {t.store.remove}
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {lowStock && <p className="mt-6 text-sm text-orange-600 dark:text-orange-400">{t.store.notEnoughStock}</p>}
              {soldOutWhileAdding && (
                <p className="mt-6 text-sm text-orange-600 dark:text-orange-400">{t.store.outOfStock}</p>
              )}
              {error && (
                <div className="mt-6 space-y-4" role="alert">
                  <p className="text-sm text-orange-600 dark:text-orange-400">{t.store.cartError}</p>
                  <WhatsAppLink />
                </div>
              )}
              {lines.length > 0 && (
                <form id="checkout-form" noValidate onSubmit={submit} className="mt-8 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.3em] text-neutral-900 dark:text-white">
                    {t.store.contactTitle}
                  </p>
                  <label className="block space-y-1">
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">{t.store.name}</span>
                    <input className={input} type="text" autoComplete="name" maxLength={120} {...field("name")} />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">{t.store.email}</span>
                    <input className={input} type="email" autoComplete="email" inputMode="email" {...field("email")} />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">{t.store.phone}</span>
                    <input className={input} type="tel" autoComplete="tel" inputMode="tel" {...field("phone")} />
                  </label>
                  {showInvalid && !valid && (
                    <p className="text-sm text-orange-600 dark:text-orange-400" role="alert">
                      {t.store.contactRequired}
                    </p>
                  )}
                </form>
              )}
            </div>

            <footer className="space-y-4 border-t border-neutral-200 px-6 py-6 dark:border-neutral-800">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-[0.3em] text-neutral-500 dark:text-neutral-400">{t.store.subtotal}</span>
                <span className="text-lg font-semibold text-neutral-900 dark:text-white">{cart ? formatPrice(cart.subtotal, language) : "—"}</span>
              </div>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{t.store.pickupNote}</p>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">{t.store.paySecure}</p>
              <button
                type="submit"
                form="checkout-form"
                disabled={busy || lines.length === 0}
                className="flex w-full items-center justify-center rounded-full bg-orange-500 py-4 text-xs font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-orange-600 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 dark:bg-orange-600 dark:hover:bg-orange-700"
              >
                {t.store.checkout}
              </button>
            </footer>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export default CartDrawer;
