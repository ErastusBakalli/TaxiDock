import type { Language } from '../phrases';
import type { SpeechResult } from './protocol';

export const pilotPair = (a: Language, b: Language) => (a === 'sq' && b === 'en') || (a === 'en' && b === 'sq');

const numerical = /[\p{N}]+(?:[.,][\p{N}]+)*/gu;
const sensitive = /(?<![\p{L}\p{N}])(?:take me to|drive me to|going to|më çoni|më dërgoni|address|street|road|avenue|fare|cost|price|lek[eë]?|euros?|dollars?|pounds?|adresa?|rrug\p{L}*|kushton|çmim\p{L}*|num(?:ber|ri)|hospital|emergency|spital\p{L}*|urgjenc\p{L}*|zero|one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|\p{L}*teen|nj[eë]|dy|tre|kat[eë]r|pes[eë]|gjasht[eë]|shtat[eë]|tet[eë]|n[eë]nt[eë]|dhjet[eë]|qind|mij[eë])(?![\p{L}\p{N}])/iu;
const safety = /(?<![\p{L}])(?:safe place|emergency|ambulance|call the police|stop the car|seat belt|vend të sigurt|ambulanc\p{L}*|telefononi policin\p{L}*|ndaloni makin\p{L}*|rrip\p{L}* të sigurisë)(?![\p{L}])/iu;

export function checkSpeech(result: SpeechResult, from: Language, to: Language) {
  if (result.language !== from && result.language !== to) return 'Choose one of the selected speakers and repeat the utterance.';
  if (!/\p{L}/u.test(result.text)) return 'No speech was recognized. Speak clearly and try again.';
  if (result.match !== null && result.match < 0.55) return 'Spoken language was uncertain. Choose a fixed speaker and repeat.';
  return '';
}

export function checkTranslation(source: string, translation: string) {
  if (!translation.trim()) return { accepted: false, message: 'The model returned an empty translation. Repeat or use the phrasebook.' };
  const sourceNumbers = (source.match(numerical) ?? []).join('|');
  const targetNumbers = (translation.match(numerical) ?? []).join('|');
  if (sourceNumbers !== targetNumbers) return { accepted: false, message: 'Translation withheld because the numbers changed. Confirm the details with the passenger.' };
  const words = translation.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length >= 5 && new Set(words).size <= 2) {
    return { accepted: false, message: 'Translation withheld because the result repeated itself. Repeat or use the phrasebook.' };
  }
  const normalizedSource = source.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (words.join('') === normalizedSource) return { accepted: false, message: 'The model returned the original wording. Repeat or use the phrasebook.' };
  if (safety.test(source) || safety.test(translation)) {
    return { accepted: false, message: 'Confirm safety requests directly with the passenger or use a safety phrase from the phrasebook.' };
  }
  if (sourceNumbers || sensitive.test(source) || sensitive.test(translation)) {
    return { accepted: false, message: 'Confirm addresses, prices and quantities directly with the passenger. The original wording is shown below.' };
  }
  return { accepted: true, message: '' };
}
