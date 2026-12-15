import { describe, expect, it } from 'vitest';
import { categories, languages, phrases, translatePhrase, type Language } from '../../src/core/phrases';
import { createPassengerId, findCommand, passengerLink, passengerTransport, radarProviders, validPassengerId } from '../../src/core/services';

describe('offline phrases', () => {
  it('covers every category and translates all supported phrase directions', () => {
    expect(new Set(phrases.map((phrase) => phrase.category))).toEqual(new Set(categories));
    const codes = Object.keys(languages) as Language[];
    for (const phrase of phrases) {
      for (const from of codes) for (const to of codes) {
        expect(phrase.text[to]).toBeTruthy();
        expect(translatePhrase(phrase.text[from], from, to)).toBe(phrase.text[to]);
      }
    }
  });
  it('normalizes case, whitespace, and terminal punctuation', () => {
    expect(translatePhrase('  WHERE would you like to go  ', 'en', 'sq')).toBe('Ku dëshironi të shkoni?');
    expect(translatePhrase('¿ADÓNDE  DESEA IR?', 'es', 'en')).toBe('Where would you like to go?');
  });
  it('rejects outside-corpus text', () => {
    expect(translatePhrase('This is outside the phrasebook.', 'en', 'sq')).toBeUndefined();
  });
});

describe('capabilities', () => {
  it('matches supported commands and reports unavailable ones', () => {
    expect(findCommand(' Open   Taxi Radar. ')).toMatchObject({ route: '/radar' });
    expect(findCommand('Start a conversation session')).toMatchObject({ session: 'start' });
    expect(findCommand('Find a charging station')).toMatchObject({ reason: expect.stringContaining('authorized') });
    expect(findCommand('request a helicopter')).toBeUndefined();
  });
  it('generates distinct 192-bit passenger identifiers in a URL fragment', () => {
    const id = createPassengerId();
    expect(validPassengerId(id)).toBe(true);
    expect(createPassengerId()).not.toBe(id);
    expect(validPassengerId('guess')).toBe(false);
    const url = new URL(passengerLink('https://taxidock.example', id));
    expect(url.pathname + url.search).toBe('/');
    expect(url.hash).toBe('#/ride/' + id);
  });
  it('rejects messages and reports unavailable Radar sources when unconfigured', async () => {
    expect(passengerTransport.configured).toBe(false);
    await expect(passengerTransport.publish(createPassengerId(), { type: 'message', language: 'en', value: 'Hello' })).rejects.toThrow('unavailable');
    const snapshots = await Promise.all(radarProviders.map((provider) => provider.read(new AbortController().signal)));
    expect(snapshots).toHaveLength(6);
    snapshots.forEach((snapshot) => expect(snapshot).toEqual({ status: 'unconfigured', lastUpdated: null, items: [] }));
  });
});
