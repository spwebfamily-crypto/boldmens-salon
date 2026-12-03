import PropTypes from "prop-types";
import { useTranslation } from "../../contexts/LanguageContext";

const WHATSAPP_NUMBER = "351912074656";

// Fallback so a sale is never blocked when the store or payment provider fails.
function WhatsAppLink({ className = "" }) {
  const t = useTranslation();
  return (
    <a
      href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(t.secret.whatsappMessage)}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center justify-center rounded-full bg-orange-500 px-6 py-3 text-xs font-semibold uppercase tracking-[0.3em] text-white transition hover:bg-orange-600 hover:text-white dark:bg-orange-600 dark:hover:bg-orange-700 ${className}`}
    >
      {t.whatsappLabel}
    </a>
  );
}

WhatsAppLink.propTypes = {
  className: PropTypes.string,
};

export default WhatsAppLink;
