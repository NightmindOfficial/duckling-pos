import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export type Locale = 'de' | 'en';
const de: Record<string, string> = {
  Menu: 'Karte',
  'Your order': 'Deine Bestellung',
  'A little pause. A good cup.': 'Eine kleine Pause. Ein guter Kaffee.',
  'Made with care, enjoyed together.': 'Mit Sorgfalt gemacht. Zusammen genossen.',
  All: 'Alles',
  'Add to order': 'Hinzufügen',
  'Not available': 'Nicht verfügbar',
  'Choose your favourites': 'Such dir etwas Gutes aus',
  'Your next coffee is just a few taps away.':
    'Dein nächster Kaffee ist nur ein paar Fingertipps entfernt.',
  'Start with something good.': 'Hier beginnt etwas Gutes.',
  'Your basket is waiting for its first coffee.': 'Dein Warenkorb wartet auf den ersten Kaffee.',
  'Order note': 'Notiz zur Bestellung',
  'Anything we should know?': 'Was dürfen wir beachten?',
  'Review order': 'Bestellung prüfen',
  'Place order': 'Bestellung abschicken',
  Total: 'Gesamt',
  Back: 'Zurück',
  Close: 'Schließen',
  Cancel: 'Abbrechen',
  Remove: 'Entfernen',
  Quantity: 'Anzahl',
  Note: 'Notiz',
  Optional: 'Optional',
  Required: 'Pflichtauswahl',
  Choose: 'Auswählen',
  'Please choose the required options.': 'Bitte wähle die erforderlichen Optionen.',
  'Check your order': 'Prüfe deine Bestellung',
  'We’ll take it from here.': 'Den Rest übernehmen wir.',
  'No payment is collected.': 'Es wird keine Zahlung erfasst.',
  'Free of charge': 'Kostenlos',
  'The café is taking a break.': 'Die Kaffeebar macht eine Pause.',
  'You can browse the menu. Ordering will be back soon.':
    'Du kannst die Karte ansehen. Bestellungen sind bald wieder möglich.',
  'Open your invitation': 'Öffne deine Einladung',
  'This little café is by invitation. Open the link your host shared to see the menu.':
    'Diese Kaffeebar ist für eingeladene Gäste. Öffne den Link deiner Gastgeber, um die Karte zu sehen.',
  'Staff sign in': 'Team-Anmeldung',
  'Sign in': 'Anmelden',
  'Sign out': 'Abmelden',
  Username: 'Benutzername',
  Password: 'Passwort',
  'Welcome back': 'Schön, dass du da bist',
  'Set up your café': 'Richte deine Kaffeebar ein',
  'Setup code': 'Einrichtungscode',
  'Create owner account': 'Adminzugang erstellen',
  'At least 12 characters': 'Mindestens 12 Zeichen',
  'The setup code is printed in your server terminal.':
    'Der Einrichtungscode steht im Server-Terminal.',
  'Connecting…': 'Verbindung wird hergestellt …',
  Live: 'Live',
  'Reconnecting…': 'Verbindung wird erneuert …',
  'Try again': 'Erneut versuchen',
  'Something went wrong.': 'Etwas ist schiefgegangen.',
  'Update cart': 'Warenkorb aktualisieren',
  'The menu changed. Update and review your cart before ordering.':
    'Die Karte wurde geändert. Aktualisiere und prüfe deinen Warenkorb vor dem Abschicken.',
  'Checking your order…': 'Bestellung wird geprüft …',
  'Check order again': 'Bestellung erneut prüfen',
  'Your order may have arrived. Retry to check it safely.':
    'Deine Bestellung könnte angekommen sein. Prüfe sie durch erneutes Senden.',
  'Waiting for acceptance': 'Wartet auf Annahme',
  'In the queue': 'In der Warteschlange',
  'In preparation': 'In Zubereitung',
  'Ready for pickup': 'Abholbereit',
  Collected: 'Abgeholt',
  Declined: 'Abgelehnt',
  Cancelled: 'Storniert',
  Order: 'Bestellung',
  'Your coffee is on its way.': 'Dein Kaffee ist unterwegs.',
  'We’re waiting for the barista to accept your order.':
    'Wir warten darauf, dass dein Barista die Bestellung annimmt.',
  'Your order has joined the queue.': 'Deine Bestellung steht in der Warteschlange.',
  'We’re making your order with care.': 'Wir bereiten deine Bestellung mit Sorgfalt zu.',
  'Come on over. Your order is ready!': 'Komm vorbei. Deine Bestellung ist fertig!',
  'Enjoy, and see you next time.': 'Lass es dir schmecken. Bis zum nächsten Mal.',
  'Please ask the barista if you have any questions.':
    'Bei Fragen hilft dir dein Barista gern weiter.',
  'Order details': 'Bestelldetails',
  'Open receipt': 'Beleg öffnen',
  'Print receipt': 'Beleg drucken',
  'Keep this page to follow your order.': 'Behalte diese Seite, um deine Bestellung zu verfolgen.',
  'Cancel order': 'Bestellung stornieren',
  'Order again': 'Noch etwas bestellen',
  'Order confirmation': 'Bestellbestätigung',
  Overview: 'Übersicht',
  Invitations: 'Einladungen',
  Team: 'Team',
  Settings: 'Einstellungen',
  History: 'Verlauf',
  Operations: 'Betrieb',
  Administration: 'Verwaltung',
  'A good day starts here.': 'Hier beginnt ein guter Tag.',
  'Your café, at a glance.': 'Deine Kaffeebar auf einen Blick.',
  'Active orders': 'Aktive Bestellungen',
  Waiting: 'Wartend',
  Ready: 'Abholbereit',
  'Recent orders': 'Letzte Bestellungen',
  'No orders yet': 'Noch keine Bestellungen',
  'Your first order will appear here.': 'Deine erste Bestellung erscheint hier.',
  'Open POS': 'POS öffnen',
  'Open kitchen': 'Küche öffnen',
  Products: 'Produkte',
  Categories: 'Kategorien',
  'New product': 'Neues Produkt',
  'Edit product': 'Produkt bearbeiten',
  'New category': 'Neue Kategorie',
  Name: 'Name',
  Description: 'Beschreibung',
  Category: 'Kategorie',
  Price: 'Preis',
  Available: 'Verfügbar',
  Archived: 'Archiviert',
  Colour: 'Farbe',
  Image: 'Bild',
  'Upload image': 'Bild hochladen',
  Save: 'Speichern',
  Saved: 'Gespeichert',
  'Sort order': 'Reihenfolge',
  Options: 'Optionen',
  'Option group': 'Optionsgruppe',
  'Add group': 'Gruppe hinzufügen',
  'Add option': 'Option hinzufügen',
  Minimum: 'Minimum',
  Maximum: 'Maximum',
  'Extra price': 'Aufpreis',
  'Invite your people.': 'Lade deine Lieblingsmenschen ein.',
  'Guests need a link, not an account. Revoking an invitation stops new orders; existing tracking links still work.':
    'Gäste brauchen einen Link, kein Konto. Ein Widerruf stoppt neue Bestellungen; bestehende Trackinglinks funktionieren weiter.',
  'Invitation name': 'Name der Einladung',
  'Create invitation': 'Einladung erstellen',
  'Copy link': 'Link kopieren',
  Copied: 'Kopiert',
  Revoke: 'Widerrufen',
  Revoked: 'Widerrufen',
  Created: 'Erstellt',
  'Copy this link now. It is only shown once.':
    'Kopiere diesen Link jetzt. Er wird nur einmal angezeigt.',
  'No invitations yet': 'Noch keine Einladungen',
  'Everyone has their place.': 'Jeder hat seinen Platz.',
  'New team member': 'Neues Teammitglied',
  Role: 'Rolle',
  Administrator: 'Administrator',
  Barista: 'Barista',
  Kitchen: 'Küche',
  'Create account': 'Zugang erstellen',
  Delete: 'Löschen',
  'Reset password': 'Passwort zurücksetzen',
  'Café name': 'Name der Kaffeebar',
  Subtitle: 'Untertitel',
  'Show prices': 'Preise anzeigen',
  'Automatically accept guest orders': 'Gastbestellungen automatisch annehmen',
  'Accept new guest orders': 'Neue Gastbestellungen erlauben',
  Currency: 'Währung',
  Timezone: 'Zeitzone',
  'Default language': 'Standardsprache',
  'Save settings': 'Einstellungen speichern',
  'Backup & recovery': 'Sicherung & Wiederherstellung',
  'Download backup': 'Sicherung herunterladen',
  'Restore with the server stopped. See the operations guide.':
    'Zum Wiederherstellen den Server stoppen. Siehe Betriebsanleitung.',
  'Pickup display': 'Gastraumanzeige',
  'Create pairing link': 'Kopplungslink erstellen',
  'Pairing link expires in 10 minutes and works once.':
    'Der Kopplungslink gilt zehn Minuten und kann einmal verwendet werden.',
  'Revoke all displays': 'Alle Anzeigen trennen',
  'Source code': 'Quellcode',
  'Show archived': 'Archivierte anzeigen',
  Confirm: 'Bestätigen',
  'This action cannot be undone.': 'Diese Aktion kann nicht rückgängig gemacht werden.',
  'Loading…': 'Wird geladen …',
  Unavailable: 'Nicht verfügbar',
  'Review your choices after updating.': 'Prüfe deine Auswahl nach der Aktualisierung.',
  'Your cart is saved on this device.': 'Dein Warenkorb wird auf diesem Gerät gespeichert.',
  'Search menu': 'Karte durchsuchen',
  'No matching products': 'Keine passenden Produkte',
  'Order confirmation, no payment receipt.': 'Bestellbestätigung ohne Zahlungsnachweis.',
  'Created at': 'Erstellt am',
  Status: 'Status',
  Source: 'Quelle',
  Guest: 'Gast',
  POS: 'POS',
  Actions: 'Aktionen',
  'Your access has expired. Please open your invitation again.':
    'Dein Zugang ist abgelaufen. Bitte öffne deine Einladung erneut.',
};
Object.assign(de, {
  'Opening hours': 'Öffnungszeiten',
  Days: 'Tage',
  'Day groups': 'Tagesgruppen',
  'Individual weekdays': 'Einzelne Wochentage',
  'Mon–Fri': 'Mo–Fr',
  'Mon–Sat': 'Mo–Sa',
  'Fri–Sun': 'Fr–So',
  'Sat–Sun': 'Sa–So',
  'Every day': 'Täglich',
  'During this period': 'In diesem Zeitraum',
  'Automatically accept': 'Automatisch annehmen',
  Closed: 'Geschlossen',
  Period: 'Zeitraum',
  'Remove period': 'Zeitraum entfernen',
  'Ends on the following day.': 'Endet am folgenden Tag.',
  'Each period defines whether orders are accepted automatically, manually or not at all. Periods may touch, but cannot overlap.':
    'Jeder Zeitraum legt fest, ob Bestellungen automatisch, manuell oder gar nicht angenommen werden. Zeiträume dürfen direkt aneinander anschließen, sich aber nicht überschneiden.',
  'This period overlaps another period. Adjust the days or times.':
    'Dieser Zeitraum überschneidet sich mit einem anderen. Passe die Tage oder Uhrzeiten an.',
  'Opening hours overlap. Please adjust the highlighted periods.':
    'Öffnungszeiten überschneiden sich. Passe die markierten Zeiträume an.',
  'Start and end time must differ.': 'Beginn und Ende müssen unterschiedlich sein.',
  'Confirmed automatically': 'Wird direkt bestätigt',
  'Confirmed by the team': 'Bestätigung durch das Team',
  'Outside these times, orders are confirmed automatically.':
    'Außerhalb dieser Zeiten werden Bestellungen automatisch bestätigt.',
  'PIN digit': 'PIN-Ziffer',
  'Renew and copy link': 'Link erneuern und kopieren',
  'You can copy this invitation again from the list.':
    'Du kannst diese Einladung später erneut aus der Liste kopieren.',
  'This order is closed and can no longer be edited.':
    'Diese Bestellung ist abgeschlossen und kann nicht mehr bearbeitet werden.',
  'Editing has ended — your barista is already preparing your order.':
    'Bearbeitungsfrist abgelaufen – dein Barista bereitet bereits zu.',
  'The PIN is incorrect.': 'Die PIN ist nicht korrekt.',
  'Too many attempts. Try again in 15 minutes.':
    'Zu viele Versuche. Bitte versuche es in 15 Minuten erneut.',
  'Automatically accept on schedule': 'Öffnungszeiten und Annahmeregeln',
  'Business details': 'Geschäftsdaten',
  'Business name': 'Geschäftsname',
  Address: 'Anschrift',
  'Contact details': 'Kontaktdaten',
  Appearance: 'Gestaltung',
  'Order acceptance': 'Bestellannahme',
  Receipts: 'Bons',
  System: 'System',
  'Make it yours': 'DEIN CAFÉ, DEIN STIL',
  'Your identity appears across the shop, POS and receipts. Leave logos empty for a neutral setup.':
    'Deine Geschäftsdaten erscheinen im Shop, im POS und auf Bons. Ohne Logo bleibt die Oberfläche neutral.',
  'Full logo': 'Vollständiges Logo',
  'Small logo': 'Kleines Logo',
  'Small logo (optional)': 'Kleines Logo (optional)',
  'No logo': 'Kein Logo',
  'No logo selected': 'Kein Logo ausgewählt',
  'SVG, PNG, JPEG or WebP · up to 2 MB. The POS uses the small logo, falling back to the full logo.':
    'SVG, PNG, JPEG oder WebP · bis 2 MB. Im POS erscheint das kleine Logo, ersatzweise das vollständige.',
  'Theme colour': 'Theme-Farbe',
  'Your accent colour, with readable text.': 'Deine Akzentfarbe mit gut lesbarer Schrift.',
  'Acceptance mode': 'Annahmemodus',
  'Manually accept': 'Manuell annehmen',
  'Always automatically accept': 'Immer automatisch annehmen',
  'Times use the business timezone. Overnight periods continue into the following day. Guests can view this schedule in the shop footer.':
    'Es gilt die Zeitzone des Geschäfts. Zeiträume über Mitternacht laufen am Folgetag weiter. Gäste können den Zeitplan im Footer des Shops ansehen.',
  Day: 'Wochentag',
  From: 'Von',
  Until: 'Bis',
  'Add time period': 'Zeitraum hinzufügen',
  'Outside the schedule': 'Außerhalb des Zeitplans',
  'Accept manually': 'Manuell annehmen',
  'Close guest ordering': 'Gastbestellungen schließen',
  'Separate queue and preparation': 'Warteschlange und Zubereitung trennen',
  'When disabled, accepted orders go straight to preparation and can be marked ready with one tap.':
    'Ohne Trennung erscheinen angenommene Bestellungen direkt in Zubereitung und lassen sich mit einem Tippen als abholbereit markieren.',
  'Display title': 'Titel der Anzeige',
  'Display subtitle': 'Untertitel der Anzeige',
  'Display footer': 'Fußzeile der Anzeige',
  'Watch for your number.': 'Achte auf deine Nummer.',
  'Enjoy your coffee.': 'Genieß deinen Kaffee.',
  'Display layout': 'Aufteilung',
  'Preparation and ready': 'Zubereitung und Abholung',
  'Ready orders only': 'Nur abholbereite Bestellungen',
  Background: 'Hintergrund',
  Light: 'Hell',
  'Columns per panel': 'Spalten je Bereich',
  'Order number size': 'Größe der Bestellnummer',
  'Highlight duration (seconds)': 'Hervorhebung (Sekunden)',
  'Show business logo': 'Geschäftslogo anzeigen',
  'Show clock': 'Uhr anzeigen',
  'Receipt logo': 'Logo auf dem Bon',
  'Paper width': 'Papierbreite',
  'Header alignment': 'Ausrichtung der Kopfzeile',
  Left: 'Links',
  Centre: 'Zentriert',
  Dividers: 'Trennlinien',
  Dashed: 'Gestrichelt',
  Solid: 'Durchgezogen',
  None: 'Keine',
  'Logo width (px)': 'Logobreite (px)',
  'Font size (px)': 'Schriftgröße (px)',
  'Receipt title': 'Bontitel',
  'Header text': 'Kopftext',
  'Footer text': 'Fußtext',
  'Show business name': 'Geschäftsnamen anzeigen',
  'Show subtitle': 'Untertitel anzeigen',
  'Show address': 'Anschrift anzeigen',
  'Show contact details': 'Kontaktdaten anzeigen',
  'Show date and time': 'Datum und Uhrzeit anzeigen',
  'Show order status': 'Bestellstatus anzeigen',
  'Show options': 'Optionen anzeigen',
  'Show item notes': 'Notizen zu Positionen anzeigen',
  'Show order note': 'Bestellnotiz anzeigen',
  'Show prices on receipts': 'Preise auf Bons anzeigen',
  'Show order source': 'Bestellquelle anzeigen',
  'Show tracking link': 'Trackinglink anzeigen',
  'Compact spacing': 'Kompakte Abstände',
  'Live preview': 'Live-Vorschau',
  'Your settings are saved.': 'Deine Einstellungen sind gespeichert.',
  'Quick PIN login': 'PIN-Schnellanmeldung',
  'Your 6-digit PIN': 'Deine sechsstellige PIN',
  'Set up your personal PIN in Administration → Team.':
    'Deine persönliche PIN legst du unter Verwaltung → Team fest.',
  Clear: 'Leeren',
  'Delete digit': 'Ziffer löschen',
  'Set PIN': 'PIN festlegen',
  'Change PIN': 'PIN ändern',
  'Save PIN': 'PIN speichern',
  'Remove PIN': 'PIN entfernen',
  'Invalid invitation': 'Einladung ungültig',
  'This invitation is invalid.': 'Diese Einladung ist ungültig.',
  'This invitation is invalid or has been revoked.':
    'Diese Einladung ist ungültig oder wurde widerrufen.',
  'Automatic acceptance schedule': 'Zeitplan für automatische Annahme',
  'No scheduled periods yet.': 'Noch keine Zeiträume eingerichtet.',
  'Outside these times, guest ordering is closed.':
    'Außerhalb dieser Zeiten sind Gastbestellungen geschlossen.',
  'Outside these times, the team accepts orders manually.':
    'Außerhalb dieser Zeiten nimmt das Team Bestellungen manuell an.',
  'Category colour': 'Kategoriefarbe',
  'Your active orders': 'Deine laufenden Bestellungen',
  'Edit order': 'Bestellung bearbeiten',
  'Save changes': 'Änderungen speichern',
  'Add a product': 'Produkt hinzufügen',
  'Choose a product': 'Produkt auswählen',
  'Reserving your order…': 'Deine Bestellung wird reserviert …',
  'Your order is reserved while you edit. Staff cannot accept it yet.':
    'Deine Bestellung ist während der Bearbeitung reserviert. Das Team kann sie noch nicht annehmen.',
  'Editing is unavailable. Close this window and try again.':
    'Bearbeitung nicht verfügbar. Schließe dieses Fenster und versuche es erneut.',
  'A product is no longer available.': 'Ein Produkt ist nicht mehr verfügbar.',
  'Made for little cafés.': 'Für kleine Cafés gemacht.',
});
Object.assign(de, {
  'Please check the highlighted fields.': 'Bitte prüfe die markierten Felder.',
  'Opening hours overlap or have identical start and end times. Please correct the periods in Order acceptance.':
    'Öffnungszeiten überlappen sich oder haben dieselbe Start- und Endzeit. Bitte korrigiere die Zeiträume unter Bestellannahme.',
  'Uploading logo…': 'Logo wird hochgeladen …',
  'Saving settings…': 'Einstellungen werden gespeichert …',
  'Changes apply to all settings tabs.': 'Speichert die Änderungen aus allen Reitern.',
  'Estimated preparation time': 'Geschätzte Zubereitungszeit',
  'Estimated remaining': 'Voraussichtlich noch',
  'Taking a little longer — your barista is on it.':
    'Es dauert etwas länger – dein Barista kümmert sich darum.',
  'Connection interrupted': 'Verbindung unterbrochen',
  'The server is currently unreachable. We are reconnecting automatically. Please keep this window open; your current entries will stay here.':
    'Der Server ist gerade nicht erreichbar. Die Verbindung wird automatisch wiederhergestellt. Lass dieses Fenster bitte geöffnet; deine aktuellen Eingaben bleiben erhalten.',
  'Drag the handle to reorder products. With a keyboard, focus a handle and use the arrow keys.':
    'Ziehe Produkte am Griff in die gewünschte Reihenfolge. Mit der Tastatur: Griff fokussieren und Pfeiltasten verwenden.',
  'Move product': 'Produkt verschieben',
  Refresh: 'Aktualisieren',
  'Load more orders': 'Weitere Bestellungen laden',
  'All orders loaded.': 'Alle Bestellungen geladen.',
  'Preparation time (seconds, optional)': 'Zubereitungsdauer (Sekunden, optional)',
  'No estimate': 'Keine Schätzung',
  'Default active': 'Vorausgewählt',
});
const LocaleContext = createContext<{
  locale: Locale;
  setLocale: (v: Locale) => void;
  t: (key: string) => string;
}>({ locale: 'de', setLocale: () => {}, t: (k) => de[k] ?? k });
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, update] = useState<Locale>(() =>
    localStorage.getItem('duckling.locale') === 'en' ? 'en' : 'de',
  );
  const setLocale = (value: Locale) => {
    localStorage.setItem('duckling.locale', value);
    document.documentElement.lang = value;
    update(value);
  };
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    if (localStorage.getItem('duckling.locale')) return;
    void api
      .info()
      .then((info) => {
        if (
          !localStorage.getItem('duckling.locale') &&
          ['de', 'en'].includes(info.settings?.locale)
        )
          update(info.settings.locale);
      })
      .catch(() => {});
  }, []);
  return (
    <LocaleContext.Provider
      value={{ locale, setLocale, t: (k) => (locale === 'de' ? (de[k] ?? k) : k) }}
    >
      {children}
    </LocaleContext.Provider>
  );
}
export const useLocale = () => useContext(LocaleContext);
