import type { Language } from './phrases';

export type PassengerRequest = {
  type: 'destination' | 'message' | 'temperature' | 'music' | 'feedback';
  value: string;
  language: Language;
};
export interface PassengerTransport {
  readonly configured: boolean;
  publish(sessionId: string, request: PassengerRequest): Promise<void>;
  subscribe(sessionId: string, receive: (request: PassengerRequest) => void): () => void;
  close(sessionId: string): Promise<void>;
}
export const passengerTransport: PassengerTransport = {
  configured: false,
  async publish() { throw new Error('Cross-device communication is unavailable.'); },
  subscribe() { return () => undefined; },
  async close() { throw new Error('Cross-device communication is unavailable.'); },
};

export function createPassengerId() {
  const random = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(random, (value) => value.toString(16).padStart(2, '0')).join('');
}
export const validPassengerId = (value: string) => /^[a-f0-9]{48}$/.test(value);
export function passengerLink(origin: string, id: string) {
  return new URL('/#/ride/' + id, origin).href;
}

type RadarKey = 'arrivals' | 'events' | 'roads' | 'charging' | 'weather' | 'history';
export type RadarObservation = { title: string; observedAt: string; sourceUrl: string };
export type RadarSnapshot =
  | { status: 'unconfigured' | 'error'; lastUpdated: null; items: [] }
  | { status: 'ready'; lastUpdated: string; items: RadarObservation[] };
export interface RadarProvider {
  id: RadarKey;
  name: string;
  description: string;
  read(signal: AbortSignal): Promise<RadarSnapshot>;
}
const inactive = (id: RadarKey, name: string, description: string): RadarProvider => ({
  id, name, description, async read() { return { status: 'unconfigured', lastUpdated: null, items: [] }; },
});
export const radarProviders = [
  inactive('arrivals', 'Airport arrivals', 'Authorized airport arrival schedules'),
  inactive('events', 'Public events', 'Local events and venue schedules'),
  inactive('roads', 'Road disruptions', 'Official road closures and delays'),
  inactive('charging', 'Charging stations', 'EV charging locations and status'),
  inactive('weather', 'Weather alerts', 'Official severe-weather advisories'),
  inactive('history', 'Historical activity', 'Aggregated, authorized taxi activity'),
];

export const commands = [
  { label: 'Open Language Assistant', match: /^open (language|language assistant)$/, route: '/language' },
  { label: 'Open Passenger Connect', match: /^open passenger( connect)?$/, route: '/passenger' },
  { label: 'Open Taxi Radar', match: /^open (taxi )?radar$/, route: '/radar' },
  { label: 'Return home', match: /^(open|return) home$/, route: '/' },
  { label: 'Start a conversation session', match: /^start (a )?conversation( session)?$/, session: 'start' },
  { label: 'Stop a conversation session', match: /^stop (a )?conversation( session)?$/, session: 'stop' },
  { label: 'Translate this sentence', match: /^translate\b/, reason: 'Copilot does not translate directly. Open Language Assistant to use the local packs or offline phrasebook.' },
  { label: 'Open passenger destination', match: /^open (the )?passenger destination$/, reason: 'Passenger destinations require a connected passenger session.' },
  { label: 'Find a charging station', match: /^find (a )?charging station$/, reason: 'Charging station data requires an authorized Radar provider.' },
  { label: 'Read passenger requests', match: /^read passenger requests$/, reason: 'Passenger requests require a configured backend.' },
  { label: 'Read taxi opportunities', match: /^read taxi opportunities$/, reason: 'Taxi opportunities require authorized Radar feeds.' },
] as const;

export function findCommand(input: string) {
  const normalized = input.toLowerCase().trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
  return commands.find((command) => command.match.test(normalized));
}
