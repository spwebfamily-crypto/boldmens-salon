import PropTypes from "prop-types";
import { useTranslation } from "../../contexts/LanguageContext";

const WHATSAPP_NUMBER = "351912074656";

function StoreStatus({ loading, error, onRetry }) {
  const t = useTranslation();

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3">
            <div className="aspect-[3/4] animate-pulse rounded-2xl bg-neutral-200 dark:bg-neutral-900" />
            <div className="h-3 w-24 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-900" />
            <div className="h-4 w-40 animate-pulse rounded-full bg-neutral-200 dark:bg-neutral-900" />
          </div>
        ))}
      </div>
    );
  }

  if (!error) return null;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-6 py-16 text-center" role="alert">
      <p className="text-base text-neutral-700 dark:text-neutral-300">{t.store.loadError}</p>
      <div className="flex flex-col gap-3 sm:flex-row">
        {error.kind !== "config" && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center rounded-full border border-neutral-900 px-6 py-3 text-xs font-semibold uppercase tracking-[0.3em] text-neutral-900 transition hover:border-orange-500 hover:bg-orange-500 hover:text-white dark:border-neutral-700 dark:text-neutral-200"
          >
            {t.store.retry}
          </button>
        )}
        <a
          href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(t.secret.whatsappMessage)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center rounded-full bg-orange-500 px-6 py-3 text-xs font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-orange-600 hover:text-white dark:bg-orange-600 dark:hover:bg-orange-700"
        >
          {t.whatsappLabel}
        </a>
      </div>
    </div>
  );
}

StoreStatus.propTypes = {
  loading: PropTypes.bool.isRequired,
  error: PropTypes.shape({ kind: PropTypes.string }),
  onRetry: PropTypes.func.isRequired,
};

export default StoreStatus;
