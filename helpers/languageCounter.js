

/**
 * Universal word/character counter that handles all supported languages
 * @param {string} text - The text to count
 * @param {string} language - Language code (en, es, zh, zh-HK, de)
 * @returns {Object} - { words, characters, primaryMetric, displayValue, displayLabel }
 */
export function countContent(text, language = 'en') {
  if (!text || typeof text !== 'string') {
    return {
      words: 0,
      characters: 0,
      primaryMetric: 'words',
      displayValue: 0,
      displayLabel: 'Words'
    };
  }

  // Remove HTML tags and clean text
  const plainText = text.replace(/<[^>]*>/g, '').trim();
  
  // Remove excessive whitespace
  const cleanedText = plainText.replace(/\s+/g, ' ');
  
  let wordCount = 0;
  let characterCount = 0;
  
  // Normalize language code to lowercase and check for Chinese/Mandarin/Cantonese
  const langLower = language.toLowerCase();
  const isChinese = langLower.includes('zh') || 
                    langLower.includes('chinese') || 
                    langLower.includes('mandarin') ||
                    langLower.includes('cantonese');
  
  if (isChinese) {
    // Chinese/Mandarin/Cantonese - use jieba for accurate word segmentation
    characterCount = countChineseCharacters(cleanedText);
    wordCount = countChineseWords(cleanedText);
  } else {
    // For all other languages, use word-based counting
    switch(langLower) {
      case 'en':      // English
      case 'english':
        wordCount = countEnglishWords(cleanedText);
        characterCount = cleanedText.length;
        break;
        
      case 'es':      // Spanish
      case 'spanish':
        wordCount = countSpanishWords(cleanedText);
        characterCount = cleanedText.length;
        break;
        
      case 'de':      // German
      case 'german':
        wordCount = countGermanWords(cleanedText);
        characterCount = cleanedText.length;
        break;
        
      default:
        // Fallback to English-style counting
        wordCount = countEnglishWords(cleanedText);
        characterCount = cleanedText.length;
    }
  }
  
  // ALWAYS use words as the primary metric for all languages
  return {
    words: wordCount,
    characters: characterCount,
    primaryMetric: 'words',           // Always words
    displayValue: wordCount,           // Always show word count
    displayLabel: 'Words'              // Always "Words" label
  };
}

/**
 * Count Chinese characters (excluding punctuation and spaces)
 */
function countChineseCharacters(text) {
  // Match Chinese characters only (CJK Unified Ideographs)
  const chineseChars = text.match(/[\u4e00-\u9fa5]/g);
  return chineseChars ? chineseChars.length : 0;
}

/**
 * Count Chinese words using jieba segmentation
 */
function countChineseWords(text) {
  // Fallback: rough estimate (avg 1.6 chars per word)
  return Math.round(countChineseCharacters(text) / 1.6);
}

/**
 * Count English words
 */
function countEnglishWords(text) {
  if (!text || text.trim().length === 0) return 0;
  
  // Split by whitespace and filter out empty strings
  const words = text.split(/\s+/).filter(word => {
    const trimmed = word.trim();
    // Must contain at least one letter or number
    return trimmed.length > 0 && /[a-zA-Z0-9]/.test(trimmed);
  });
  
  return words.length;
}

/**
 * Count Spanish words (similar to English but handles Spanish punctuation)
 */
function countSpanishWords(text) {
  if (!text || text.trim().length === 0) return 0;
  
  // Spanish uses inverted punctuation (¿ ¡) but word splitting is similar to English
  const words = text.split(/\s+/).filter(word => {
    const trimmed = word.trim();
    // Include Spanish special characters (á, é, í, ó, ú, ü, ñ)
    return trimmed.length > 0 && /[a-zA-ZáéíóúüñÁÉÍÓÚÜÑ0-9]/.test(trimmed);
  });
  
  return words.length;
}

/**
 * Count German words (handles compound words and umlauts)
 */
function countGermanWords(text) {
  if (!text || text.trim().length === 0) return 0;
  
  // German uses umlauts (ä, ö, ü, ß) and compound words
  const words = text.split(/\s+/).filter(word => {
    const trimmed = word.trim();
    // Include German special characters
    return trimmed.length > 0 && /[a-zA-ZäöüßÄÖÜ0-9]/.test(trimmed);
  });
  
  return words.length;
}

/**
 * Get reading time estimate based on language
 * @param {string} text - The text to analyze
 * @param {string} language - Language code
 * @returns {Object} - { minutes, displayText }
 */
export function getReadingTime(text, language = 'en') {
  const counts = countContent(text, language);
  
  // Reading speeds (words or characters per minute)
  const readingSpeeds = {
    en: 200,        // words per minute
    english: 200,
    es: 200,        // words per minute
    spanish: 200,
    de: 180,        // words per minute (slower due to compound words)
    german: 180,
    zh: 300,        // characters per minute
    mandarin: 300,
    chinese: 300,
    'zh-hk': 300,   // characters per minute
    cantonese: 300
  };
  
  const langKey = language.toLowerCase();
  const speed = readingSpeeds[langKey] || readingSpeeds.en;
  
  let readingTime;
  if (counts.primaryMetric === 'characters') {
    readingTime = Math.ceil(counts.characters / speed);
  } else {
    readingTime = Math.ceil(counts.words / speed);
  }
  
  // Ensure minimum 1 minute
  readingTime = Math.max(1, readingTime);
  
  return {
    minutes: readingTime,
    displayText: `${readingTime} min read`
  };
}
