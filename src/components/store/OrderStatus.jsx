import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { useSearchParams } from "react-router-dom";
import { useCart } from "../../contexts/CartContext";
import { forgetPendingOrder } from "../../lib/pendingOrder";
import { useTranslation } from "../../contexts/LanguageContext";
import { getOrder } from "../../lib/storeApi";

const MAX_CHECKS = 15;

// Shown on /secret?order=BM-XXXXXX when the buyer comes back from SumUp's payment page.
// The server confirms with SumUp, so this keeps asking for a short while if needed.
function OrderStatus({ pollMs = 2000 }) {
  const t = useTranslation();
  const { clear } = useCart();
  const [params] = useSearchParams();
  const reference = params.get("order");
  const [status, setStatus] = useState(reference ? "pending" : null);

  useEffect(() => {
    if (!reference) return undefined;
    let cancelled = false;
    let timer;
    let checks = 0;

    const check = async () => {
      checks += 1;
      let next = "pending";
      try {
        next = (await getOrder(reference)).status;
      } catch (error) {
        if (error?.kind === "user") next = "cancelled"; // unknown or invalid reference
        // otherwise keep showing "pending" and try again
      }
      if (cancelled) return;
      if (next === "paid") {
        clear();
        forgetPendingOrder(reference);
      }
      if (next === "pending") {
        if (checks < MAX_CHECKS) timer = setTimeout(check, pollMs);
        else next = "later"; // the email will confirm it
      }
      setStatus(next);
    };

    check();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [reference, pollMs, clear]);

  if (!reference || !status) return null;

  const message = {
    paid: t.store.orderPaid,
    pending: t.store.orderPending,
    later: t.store.orderLater,
  }[status] ?? t.store.orderFailed;
  const accent =
    status === "paid"
      ? "border-orange-500"
      : status === "pending" || status === "later"
        ? "border-neutral-300 dark:border-neutral-700"
        : "border-neutral-900 dark:border-neutral-500";

  return (
    <div
      role="status"
      className={`mb-10 rounded-[32px] border bg-white p-6 dark:bg-neutral-900 ${accent}`}
    >
      <p className="text-sm text-neutral-900 dark:text-white">{message}</p>
      <p className="mt-3 text-xs uppercase tracking-[0.3em] text-neutral-500 dark:text-neutral-400">
        {t.store.orderReference}: <span className="font-semibold text-orange-600 dark:text-orange-400">{reference}</span>
      </p>
    </div>
  );
}

OrderStatus.propTypes = {
  pollMs: PropTypes.number,
};

export default OrderStatus;
