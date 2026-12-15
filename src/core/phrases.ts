export const languages = {
  sq: 'Albanian', en: 'English', it: 'Italian', de: 'German',
  fr: 'French', es: 'Spanish', el: 'Greek',
} as const;
export type Language = keyof typeof languages;
export const locales: Record<Language, string> = {
  sq: 'sq-AL', en: 'en-GB', it: 'it-IT', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', el: 'el-GR',
};

export const categories = ['Destinations', 'Payments', 'Luggage', 'Traffic', 'Airports', 'Hotels', 'Comfort', 'Safety'] as const;
type Category = (typeof categories)[number];
type Phrase = { id: string; category: Category; text: Record<Language, string> };

export const phrases: Phrase[] = [
  { id: 'where', category: 'Destinations', text: {
    sq: 'Ku dëshironi të shkoni?', en: 'Where would you like to go?', it: 'Dove desidera andare?',
    de: 'Wohin möchten Sie fahren?', fr: 'Où souhaitez-vous aller ?', es: '¿Adónde desea ir?', el: 'Πού θα θέλατε να πάτε;',
  } },
  { id: 'address', category: 'Destinations', text: {
    sq: 'A mund të ma tregoni adresën?', en: 'Could you show me the address?', it: 'Può mostrarmi l’indirizzo?',
    de: 'Können Sie mir die Adresse zeigen?', fr: 'Pourriez-vous me montrer l’adresse ?', es: '¿Podría mostrarme la dirección?', el: 'Μπορείτε να μου δείξετε τη διεύθυνση;',
  } },
  { id: 'payment', category: 'Payments', text: {
    sq: 'Dëshironi të paguani me kartë apo me para në dorë?', en: 'Would you like to pay by card or in cash?', it: 'Preferisce pagare con carta o in contanti?',
    de: 'Möchten Sie mit Karte oder bar bezahlen?', fr: 'Souhaitez-vous payer par carte ou en espèces ?', es: '¿Desea pagar con tarjeta o en efectivo?', el: 'Θέλετε να πληρώσετε με κάρτα ή με μετρητά;',
  } },
  { id: 'receipt', category: 'Payments', text: {
    sq: 'Dëshironi një faturë?', en: 'Would you like a receipt?', it: 'Desidera una ricevuta?',
    de: 'Möchten Sie eine Quittung?', fr: 'Souhaitez-vous un reçu ?', es: '¿Desea un recibo?', el: 'Θέλετε απόδειξη;',
  } },
  { id: 'luggage', category: 'Luggage', text: {
    sq: 'A t’ju ndihmoj me bagazhet?', en: 'May I help you with your luggage?', it: 'Posso aiutarla con i bagagli?',
    de: 'Darf ich Ihnen mit dem Gepäck helfen?', fr: 'Puis-je vous aider avec vos bagages ?', es: '¿Puedo ayudarle con el equipaje?', el: 'Μπορώ να σας βοηθήσω με τις αποσκευές σας;',
  } },
  { id: 'traffic', category: 'Traffic', text: {
    sq: 'Ka shumë trafik. Mund të vonohemi.', en: 'Traffic is heavy. We may be delayed.', it: 'C’è molto traffico. Potremmo arrivare in ritardo.',
    de: 'Es gibt viel Verkehr. Wir könnten uns verspäten.', fr: 'La circulation est dense. Nous pourrions avoir du retard.', es: 'Hay mucho tráfico. Podríamos retrasarnos.', el: 'Έχει πολλή κίνηση. Ίσως καθυστερήσουμε.',
  } },
  { id: 'wait-here', category: 'Traffic', text: {
    sq: 'Ju lutem, prisni këtu.', en: 'Please wait here.', it: 'Per favore, aspetti qui.',
    de: 'Bitte warten Sie hier.', fr: 'Veuillez attendre ici.', es: 'Por favor, espere aquí.', el: 'Παρακαλώ, περιμένετε εδώ.',
  } },
  { id: 'how-long-wait', category: 'Traffic', text: {
    sq: 'Sa kohë duhet të pres?', en: 'How long should I wait?', it: 'Quanto tempo devo aspettare?',
    de: 'Wie lange soll ich warten?', fr: 'Combien de temps dois-je attendre ?', es: '¿Cuánto tiempo debo esperar?', el: 'Πόση ώρα πρέπει να περιμένω;',
  } },
  { id: 'terminal', category: 'Airports', text: {
    sq: 'Në cilin terminal po shkoni?', en: 'Which terminal are you going to?', it: 'A quale terminal deve andare?',
    de: 'Zu welchem Terminal möchten Sie?', fr: 'À quel terminal allez-vous ?', es: '¿A qué terminal va?', el: 'Σε ποιον τερματικό σταθμό πηγαίνετε;',
  } },
  { id: 'hotel', category: 'Hotels', text: {
    sq: 'Si quhet hoteli juaj?', en: 'What is the name of your hotel?', it: 'Come si chiama il suo hotel?',
    de: 'Wie heißt Ihr Hotel?', fr: 'Comment s’appelle votre hôtel ?', es: '¿Cómo se llama su hotel?', el: 'Πώς λέγεται το ξενοδοχείο σας;',
  } },
  { id: 'temperature', category: 'Comfort', text: {
    sq: 'A është në rregull temperatura?', en: 'Is the temperature comfortable?', it: 'La temperatura va bene?',
    de: 'Ist die Temperatur angenehm?', fr: 'La température vous convient-elle ?', es: '¿Le parece bien la temperatura?', el: 'Σας βολεύει η θερμοκρασία;',
  } },
  { id: 'seatbelt', category: 'Safety', text: {
    sq: 'Ju lutem, vendosni rripin e sigurimit.', en: 'Please fasten your seat belt.', it: 'Allacci la cintura di sicurezza, per favore.',
    de: 'Bitte schnallen Sie sich an.', fr: 'Veuillez attacher votre ceinture.', es: 'Por favor, abróchese el cinturón.', el: 'Παρακαλώ, δέστε τη ζώνη ασφαλείας σας.',
  } },
  { id: 'safe-stop', category: 'Safety', text: {
    sq: 'Ju lutem, ndaloni në një vend të sigurt.', en: 'Please stop in a safe place.', it: 'Per favore, si fermi in un luogo sicuro.',
    de: 'Bitte halten Sie an einem sicheren Ort an.', fr: 'Veuillez vous arrêter dans un endroit sûr.',
    es: 'Por favor, deténgase en un lugar seguro.', el: 'Παρακαλώ, σταματήστε σε ασφαλές σημείο.',
  } },
];

const normalize = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(/[’‘]/g, "'").replace(/[\p{P}\p{S}]+$/gu, '').replace(/^[\p{P}\p{S}]+/gu, '').replace(/\s+/g, ' ').trim();

export function translatePhrase(value: string, from: Language, to: Language) {
  const input = normalize(value.trim());
  return phrases.find((phrase) => normalize(phrase.text[from]) === input)?.text[to];
}
