export type LanguageCode = 'en' | 'hi';

export interface TranslationKeys {
  skipToMain: string;
  nav: {
    home: string;
    about: string;
    doctors: string;
    departments: string;
    services: string;
    contact: string;
    patientPortal: string;
    bookAppointment: string;
    emergencyHelpline: string;
    languageLabel: string;
  };
  a11y: {
    buttonLabel: string;
    panelTitle: string;
    panelSubtitle: string;
    closePanel: string;
    textSize: string;
    increaseText: string;
    decreaseText: string;
    resetText: string;
    displayModes: string;
    highContrast: string;
    darkMode: string;
    lightMode: string;
    grayscale: string;
    readingAndSpacing: string;
    highlightLinks: string;
    highlightHeadings: string;
    lineSpacing: string;
    letterSpacing: string;
    dyslexiaFont: string;
    motionAndPointer: string;
    reduceAnimations: string;
    pauseAnimations: string;
    largeCursor: string;
    languageSection: string;
    clinicalNotice: string;
    resetAll: string;
    activeSettings: string;
  };
  chat: {
    launcher: string;
    title: string;
    close: string;
    placeholder: string;
    send: string;
    typing: string;
    textAlternativeNote: string;
  };
}

export const translations: Record<LanguageCode, TranslationKeys> = {
  en: {
    skipToMain: 'Skip to main content',
    nav: {
      home: 'Home',
      about: 'About Us',
      doctors: 'Doctors',
      departments: 'Departments',
      services: 'Services',
      contact: 'Contact',
      patientPortal: 'Patient Portal',
      bookAppointment: 'Book Appointment',
      emergencyHelpline: '24/7 Emergency',
      languageLabel: 'Language',
    },
    a11y: {
      buttonLabel: 'Accessibility Options',
      panelTitle: 'Accessibility Settings',
      panelSubtitle: 'Customize display, reading, motion, and language preferences. Saved automatically.',
      closePanel: 'Close accessibility settings',
      textSize: 'Text Size',
      increaseText: 'Increase Text',
      decreaseText: 'Decrease Text',
      resetText: 'Reset Size',
      displayModes: 'Contrast & Color Modes',
      highContrast: 'High Contrast',
      darkMode: 'Dark Mode',
      lightMode: 'Light Mode',
      grayscale: 'Grayscale',
      readingAndSpacing: 'Reading & Typography',
      highlightLinks: 'Highlight Links',
      highlightHeadings: 'Highlight Headings',
      lineSpacing: 'Line Spacing',
      letterSpacing: 'Letter Spacing',
      dyslexiaFont: 'Dyslexia-Friendly Font',
      motionAndPointer: 'Motion & Pointer',
      reduceAnimations: 'Reduce Animations',
      pauseAnimations: 'Pause Animations',
      largeCursor: 'Large Cursor',
      languageSection: 'Language / भाषा',
      clinicalNotice:
        'Navigation and interface controls adapt to your selected language. Critical medical and clinical information remains in reviewed English for accuracy.',
      resetAll: 'Reset All Accessibility Settings',
      activeSettings: 'active',
    },
    chat: {
      launcher: 'AI Receptionist',
      title: 'Maya • AI Receptionist',
      close: 'Close AI Receptionist chat',
      placeholder: 'Type your message to Maya about doctors or booking...',
      send: 'Send message',
      typing: 'Maya is typing...',
      textAlternativeNote: 'Text-based assistant — no voice input required.',
    },
  },
  hi: {
    skipToMain: 'मुख्य सामग्री पर जाएं',
    nav: {
      home: 'होम',
      about: 'हमारे बारे में',
      doctors: 'डॉक्टर',
      departments: 'विभाग',
      services: 'सेवाएं',
      contact: 'संपर्क करें',
      patientPortal: 'रोगी पोर्टल',
      bookAppointment: 'अपॉइंटमेंट बुक करें',
      emergencyHelpline: '24/7 आपातकालीन',
      languageLabel: 'भाषा',
    },
    a11y: {
      buttonLabel: 'एक्सेसिबिलिटी विकल्प',
      panelTitle: 'एक्सेसिबिलिटी सेटिंग्स',
      panelSubtitle: 'डिस्प्ले, पढ़ने, गति और भाषा की प्राथमिकताएं चुनें। यह अपने आप सेव होती हैं।',
      closePanel: 'एक्सेसिबिलिटी सेटिंग्स बंद करें',
      textSize: 'फ़ॉन्ट आकार',
      increaseText: 'फ़ॉन्ट बड़ा करें',
      decreaseText: 'फ़ॉन्ट छोटा करें',
      resetText: 'आकार रीसेट',
      displayModes: 'कंट्रास्ट और रंग मोड',
      highContrast: 'हाई कंट्रास्ट',
      darkMode: 'डार्क मोड',
      lightMode: 'लाइट मोड',
      grayscale: 'ग्रेस्केल',
      readingAndSpacing: 'पठन और टाइपोग्राफी',
      highlightLinks: 'लिंक हाइलाइट करें',
      highlightHeadings: 'शीर्षक हाइलाइट करें',
      lineSpacing: 'लाइन स्पेसिंग',
      letterSpacing: 'अक्षर स्पेसिंग',
      dyslexiaFont: 'डिस्लेक्सिया-अनुकूल फ़ॉन्ट',
      motionAndPointer: 'मोशन और पॉइंटर',
      reduceAnimations: 'एनिमेशन कम करें',
      pauseAnimations: 'एनिमेशन रोकें',
      largeCursor: 'बड़ा कर्सर',
      languageSection: 'भाषा / Language',
      clinicalNotice:
        'नेविगेशन और इंटरफ़ेस नियंत्रण आपकी चुनी हुई भाषा में दिखेंगे। सटीकता के लिए महत्वपूर्ण चिकित्सीय जानकारी समीक्षित अंग्रेज़ी में ही रहती है।',
      resetAll: 'सभी एक्सेसिबिलिटी सेटिंग्स रीसेट करें',
      activeSettings: 'सक्रिय',
    },
    chat: {
      launcher: 'AI रिसेप्शनिस्ट',
      title: 'माया • AI रिसेप्शनिस्ट',
      close: 'AI रिसेप्शनिस्ट चैट बंद करें',
      placeholder: 'डॉक्टर या अपॉइंटमेंट के बारे में संदेश लिखें...',
      send: 'संदेश भेजें',
      typing: 'माया लिख रही हैं...',
      textAlternativeNote: 'टेक्स्ट-आधारित सहायता — वॉइस इनपुट आवश्यक नहीं है।',
    },
  },
};
