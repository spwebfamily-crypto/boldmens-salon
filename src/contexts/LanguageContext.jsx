import { createContext, useContext, useEffect, useState } from "react";
import PropTypes from "prop-types";
import { translations } from "../data/translations";

const STORAGE_KEY = "language";
const HTML_LANG = { PT: "pt-PT", EN: "en", ES: "es", RU: "ru" };

const LanguageContext = createContext();

export const useLanguage = () => useContext(LanguageContext);

export const useTranslation = () => {
  const { language } = useLanguage();
  return translations[language] ?? translations.PT;
};

function readSavedLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved && translations[saved] ? saved : "PT";
  } catch {
    return "PT";
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(readSavedLanguage);

  useEffect(() => {
    document.documentElement.lang = HTML_LANG[language] ?? "pt-PT";
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // storage unavailable (private mode); language still works for this visit
    }
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

LanguageProvider.propTypes = {
  children: PropTypes.node.isRequired,
};
