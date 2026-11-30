import type { Settings } from './index.js';

export const defaultSettings: Settings = {
  name: 'Mein Café',
  subtitle: '',
  logo: '',
  smallLogo: '',
  address: '',
  contact: '',
  accentColor: '#204f40',
  pricesEnabled: false,
  autoAccept: false,
  acceptanceMode: 'manual',
  acceptanceSchedule: [],
  outsideSchedule: 'manual',
  detailedPreparation: false,
  isOpen: true,
  currency: 'EUR',
  timezone: 'Europe/Berlin',
  locale: 'de',
  display: {
    title: '',
    subtitle: '',
    footer: '',
    layout: 'split',
    background: 'accent',
    columns: 3,
    numberSize: 66,
    animationSeconds: 8,
    showLogo: true,
    showClock: true,
  },
  receipt: {
    logo: 'full',
    logoWidth: 180,
    paperWidth: '80',
    fontSize: 14,
    alignment: 'center',
    divider: 'dashed',
    title: '',
    header: '',
    footer: '',
    showName: true,
    showSubtitle: true,
    showAddress: true,
    showContact: true,
    showDate: true,
    showStatus: false,
    showOptions: true,
    showItemNotes: true,
    showOrderNote: true,
    showPrices: true,
    showSource: false,
    showTrackingLink: false,
    compact: false,
  },
};
export const pastelPalette = [
  '#e4ebd9',
  '#f5dfd6',
  '#e4def3',
  '#dceaf1',
  '#f6e9c8',
  '#f2dce5',
  '#d7eae3',
  '#e9e2da',
];

export function contrastText(hex: string): '#ffffff' | '#000000' {
  const channels = hex
    .replace('#', '')
    .match(/.{2}/g)
    ?.map((v) => {
      const s = parseInt(v, 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) ?? [0, 0, 0];
  const light = channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
  const darkLuminance = 0;
  return (light + 0.05) / (darkLuminance + 0.05) >= 1.05 / (light + 0.05) ? '#000000' : '#ffffff';
}
