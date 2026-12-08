import 'package:material_ui/material_ui.dart';
import 'package:intl/intl.dart';

import 'dart:math' as math;

const translations = <String, String>{
  'Menu updated': 'Karte aktualisiert',
  'Please review your order': 'Bitte Bestellung prüfen',
  'Check the order method above.': 'Bitte Bestellmethode prüfen.',
  'Check item quantities above.': 'Bitte Mengen prüfen.',

  'This installation needs initial setup. Ask your administrator to finish setup in the browser.': 'Diese Installation muss zuerst eingerichtet werden. Bitte deine Administration, die Einrichtung im Browser abzuschließen.',
  'Edit item': 'Position bearbeiten',
  'Connect to server': 'Mit Server verbinden',
  'Enter the address you use to open Duckling POS in a browser.':
      'Gib die Adresse ein, unter der ihr Duckling POS im Browser öffnet.',
  'Where do I find the address?': 'Wo finde ich die Adresse?',
  'Use the same address as the browser version. If you do not know it, ask your team.': 'Es ist dieselbe Adresse wie im Browser. Falls du sie nicht kennst, frag in deinem Team nach.',
  'Setup guide': 'Einrichtungsanleitung',
  'Development only': 'Nur für die Entwicklung',
  'Could not open the setup guide.':
      'Die Einrichtungsanleitung konnte nicht geöffnet werden.',
  'POS appearance settings': 'POS-Gestaltungseinstellungen',
  'The matching products are already free. No discount is needed.':
      'Die passenden Produkte sind bereits gratis. Ein Rabatt ist nicht nötig.',
  'Test order': 'Testbestellung',
  'Minimum order value': 'Mindestbestellwert',
  'Remaining': 'Noch nötig',
  'This promo code is disabled.': 'Dieser Promo-Code ist deaktiviert.',
  'This promo code uses a different currency.':
      'Dieser Promo-Code gilt für eine andere Währung.',
  'This promo code is not valid yet.':
      'Dieser Promo-Code ist noch nicht gültig.',
  'This promo code has expired.': 'Dieser Promo-Code ist abgelaufen.',
  'This promo code is only available through selected invitation links.':
      'Dieser Promo-Code ist nur über ausgewählte Einladungslinks einlösbar.',
  'This promo code has reached its redemption limit.':
      'Dieser Promo-Code wurde bereits maximal oft eingelöst.',
  'This promo code is only available for takeaway orders.':
      'Dieser Promo-Code gilt nur für Bestellungen zum Mitnehmen.',
  'This promo code is only available for dine-in orders.':
      'Dieser Promo-Code gilt nur für Bestellungen für hier.',
  'This promo code does not exist.': 'Dieser Promo-Code existiert nicht.',
  'This promo code cannot be combined with other promo codes.':
      'Dieser Promo-Code kann nicht mit anderen Promo-Codes kombiniert werden.',
  'The minimum order value for this promo code has not been reached.':
      'Der Mindestbestellwert für diesen Promo-Code ist noch nicht erreicht.',
  'This promo code requires eligible products in the basket.':
      'Für diesen Promo-Code müssen passende Produkte im Warenkorb liegen.',
  'This promo code does not reduce the remaining eligible amount.': 'Dieser Promo-Code reduziert den verbleibenden berechtigten Betrag nicht weiter.',
  'Each promo code can only be used once per order.':
      'Jeder Promo-Code kann pro Bestellung nur einmal verwendet werden.',
  'This promo code is unavailable.': 'Dieser Promo-Code ist nicht verfügbar.',
  'This promo code does not apply to this basket.':
      'Dieser Promo-Code ist auf diesen Warenkorb nicht anwendbar.',
  'Promo codes are applied from top to bottom to the remaining eligible amount.': 'Promo-Codes werden von oben nach unten auf den jeweils verbleibenden berechtigten Betrag angewendet.',
  'Dine-in discount': 'Für-Hier-Rabatt',
  'An existing order can keep or remove its promo codes. Use a new order to redeem another code.': 'Bestehende Bestellungen können ihre Promo-Codes behalten oder entfernen. Andere Codes können nur bei einer neuen Bestellung eingelöst werden.',
  'The currency changed. Remove the promo codes or place a separate order.': 'Die Währung wurde geändert. Entferne die Promo-Codes oder gib eine neue Bestellung auf.',
  'Promo codes': 'Promo-Codes',
  'Promo': 'Promo',
  'Select promo code': 'Promo-Code auswählen',
  'No active promo codes are available.':
      'Momentan sind keine aktiven Promo-Codes vorhanden.',
  'Product promo codes': 'Produkt-Promo-Codes',
  'Already applied to this order.':
      'Wird bereits auf diese Bestellung angewendet.',
  'Apply this code when adding the product.':
      'Diesen Code beim Hinzufügen des Produkts anwenden.',
  'Use no more than 20 promo codes per order.':
      'Pro Bestellung sind höchstens 20 Promo-Codes möglich.',
  'The current server stays connected until the new address has been verified. Switching signs you out and clears this device’s unsent basket.': 'Der bisherige Server bleibt verbunden, bis die neue Adresse geprüft ist. Beim Wechsel wirst du abgemeldet und der lokale Warenkorb wird geleert.',
  'Connect and switch': 'Verbinden und wechseln',
  'Back to POS': 'Zurück zum POS',
  'Your server address and an encrypted login session are saved on this device. Change the address from the account menu or Operations controls.': 'Serveradresse und Anmeldesitzung werden auf diesem Gerät gespeichert; die Sitzung ist verschlüsselt. Ändere die Adresse im Kontomenü oder unter Betrieb.',
  'Check the current order first': 'Aktuelle Bestellung zuerst prüfen',
  'An order is being sent or awaiting confirmation. Resolve it before changing servers so it cannot be submitted to the wrong café.': 'Eine Bestellung wird gerade gesendet oder wartet auf Bestätigung. Kläre zuerst ihren Status, bevor du den Server wechselst.',
  'Order': 'Bestellung',
  'Keep screen awake': 'Bildschirm eingeschaltet lassen',
  'Keep this device’s display on while the POS is open.': 'Das Display dieses Geräts bleibt eingeschaltet, solange das POS geöffnet ist.',
  'This browser could not keep the screen awake. Use HTTPS and keep the POS visible.': 'Der Bildschirm-Wachmodus konnte nicht aktiviert werden. Verwende HTTPS und lasse das POS im Vordergrund.',
  'Category availability': 'Verfügbarkeit der Kategorien',
  'Unavailable categories block all their products. Individual product settings stay saved.': 'Nicht verfügbare Kategorien sperren alle zugehörigen Produkte. Die einzelnen Produkteinstellungen bleiben erhalten.',
  'Decline this order?': 'Bestellung wirklich ablehnen?',
  'Are you sure? The guest will be notified that this order was declined.': 'Bist du sicher? Der Gast wird über die Ablehnung dieser Bestellung informiert.',
  'Yes, decline order': 'Ja, Bestellung ablehnen',
  'The basket changed. Check the code again.':
      'Der Warenkorb wurde geändert. Prüfe den Code erneut.',
  'Promo code': 'Promo-Code',
  'Apply': 'Anwenden',
  'Remove code': 'Code entfernen',
  'The promo code requires eligible products and its minimum order value. Update the cart or remove the code.': 'Für diesen Promo-Code müssen passende Produkte und der Mindestbestellwert im Warenkorb sein. Passe den Warenkorb an oder entferne den Code.',
  'This promo code is invalid, expired or not available for this order.': 'Dieser Promo-Code ist ungültig, abgelaufen oder für diese Bestellung nicht verfügbar.',
  'Promo codes are not enabled.': 'Promo-Codes sind nicht aktiviert.',
  'Controls': 'Betrieb',
  'Emulator: use http://10.0.2.2:5173 to reach npm run dev on your computer. Local HTTP is only available in debug builds.': 'Im Emulator erreichst du npm run dev auf deinem Rechner unter http://10.0.2.2:5173. Lokales HTTP steht nur in Debug-Builds zur Verfügung.',
  'View order': 'Bestellung ansehen',
  'PIN sign-in is blocked for this IP for 24 hours. Use your password instead.': 'Die PIN-Anmeldung ist für diese IP-Adresse 24 Stunden gesperrt. Nutze stattdessen dein Passwort.',
  'The PIN is incorrect.': 'Die PIN ist falsch.',
  'Server address': 'Serveradresse',
  'Connect': 'Verbinden',
  'Change server': 'Server wechseln',
  'Connect to your café’s self-hosted server. Sign in with your staff account on the next screen.': 'Verbinde dich mit dem Server deiner Kaffeebar. Anschließend meldest du dich mit deinem Team-Konto an.',
  'Enter the HTTPS address of your Duckling POS server.':
      'Gib die HTTPS-Adresse deines Duckling-POS-Servers ein.',
  'This address is not a Duckling POS server.':
      'Unter dieser Adresse wurde kein Duckling-POS-Server gefunden.',
  'Could not connect. Check the address and your connection, then try again.': 'Verbindung fehlgeschlagen. Prüfe die Adresse und deine Internetverbindung und versuche es erneut.',
  'Your server address and an encrypted login session are saved on this device. You can change servers after signing out.': 'Die Serveradresse und eine verschlüsselte Anmeldesitzung werden auf diesem Gerät gespeichert. Nach dem Abmelden kannst du den Server wechseln.',
  'Save changes': 'Änderungen speichern',
  'Saving…': 'Wird gespeichert…',
  'Remove PIN': 'PIN entfernen',
  'Set PIN': 'PIN festlegen',
  'Change PIN': 'PIN ändern',
  'License': 'Lizenz',
  'Project license': 'Projektlizenz',
  'Third-party notices': 'Drittanbieter-Hinweise',
  'The license could not be loaded.': 'Die Lizenz konnte nicht geladen werden.',
  'Maximum per order': 'Maximal pro Bestellung',
  'All configurations combined': 'Alle Varianten zusammen',
  'Already ordered': 'Bereits bestellt',
  'Quantity limit exceeded': 'Mengenlimit überschritten',
  'Reduce quantities or change the order method to continue.':
      'Reduziere die Anzahl oder ändere die Bestellmethode, um fortzufahren.',
  'free': 'gratis',
  'Time to accept': 'Zeit zur Annahme',
  'Auto-decline in': 'Automatische Ablehnung nach Ablauf',
  'Acceptance due soon': 'Annahmefrist läuft bald ab',
  'Acceptance deadline imminent': 'Annahmefrist endet gleich',
  'Acceptance deadline reached': 'Annahmefrist abgelaufen',
  'Auto-decline waits for the guest edit.':
      'Automatische Ablehnung wartet auf die Gastbearbeitung.',

  'The menu changed. Update and review your cart before ordering.': 'Die Karte wurde aktualisiert. Aktualisiere und prüfe deinen Warenkorb vor dem Bestellen.',
  'Incompatible options in this product will be deselected.':
      'Nicht passende Optionen dieses Produkts werden abgewählt.',
  'Operations controls': 'Betrieb',
  'Adjust the daily operation of your café.':
      'Steuere den laufenden Betrieb deiner Kaffeebar.',
  'Accept new guest orders': 'Neue Gastbestellungen erlauben',
  'Pausing affects guest orders. POS orders remain possible after confirmation.': 'Eine Pause betrifft Gastbestellungen. POS-Bestellungen bleiben nach Bestätigung möglich.',
  'Guest ordering is open.': 'Gastbestellungen werden entgegengenommen.',
  'Guest ordering is enabled, but the opening-hours policy is currently closed.': 'Gastbestellungen sind freigegeben, laut Öffnungszeiten aber gerade geschlossen.',
  'Guest ordering is paused.': 'Gastbestellungen sind pausiert.',
  'Existing orders continue. Your acceptance policy and opening hours remain in effect.': 'Bestehende Bestellungen laufen weiter. Deine Annahmeregeln und Öffnungszeiten gelten weiterhin.',
  'Order method conflict': 'Bestellmethode passt nicht',
  'These options cannot share an order method. Change your selection.': 'Für diese Optionen gibt es keine gemeinsame Bestellmethode. Bitte ändere die Auswahl.',
  'This selection does not match the current order method. Change the method for this order?': 'Diese Auswahl passt nicht zur aktuellen Bestellmethode. Möchtest du die Methode für diese Bestellung ändern?',
  'Existing basket items will be checked against the new method.': 'Bereits vorhandene Produkte im Warenkorb werden auf die neue Methode geprüft.',
  'Change order method': 'Bestellmethode ändern',
  'This configuration needs a different order method. You can change it when adding the product.': 'Diese Konfiguration benötigt eine andere Bestellmethode. Du kannst sie beim Hinzufügen ändern.',
  'These items do not match the selected order method.':
      'Diese Produkte passen nicht zur gewählten Bestellmethode.',
  'Change the order method or remove the marked items before submitting.': 'Ändere die Bestellmethode oder entferne die markierten Produkte, bevor du die Bestellung abschickst.',
  'Discounts': 'Rabatte',
  'Discount': 'Rabatt',
  'Order discount': 'Bestellrabatt',
  'Takeaway discount': 'To-Go-Rabatt',
  'Apply to': 'Anwenden auf',
  'Entire order': 'Gesamte Bestellung',
  'Percentage': 'Prozent',
  'Discount value': 'Rabatthöhe',
  'Enter a valid discount.': 'Gib einen gültigen Rabatt ein.',
  'Description (optional)': 'Beschreibung (optional)',
  'Discounts are capped at the remaining amount. Order discounts follow position and takeaway discounts.': 'Rabatte sind auf den verbleibenden Betrag begrenzt. Bestellrabatte folgen nach Positions- und To-Go-Rabatten.',
  'Remove discount': 'Rabatt entfernen',
  'Reason (optional)': 'Grund (optional)',
  'Additional details (optional)': 'Weitere Angaben (optional)',
  'No reason': 'Kein Grund',
  'Product cannot be prepared': 'Produkt kann nicht zubereitet werden',
  'Cancelled at the customer’s request':
      'Bestellung wurde auf Kundenwunsch storniert',
  'Order entered incorrectly': 'Fehler bei der Bestellung',
  'Outside opening hours': 'Außerhalb der Öffnungszeiten',
  'Order was not collected': 'Bestellung wurde nicht abgeholt',
  'Too many order requests': 'Zu viele Bestellanfragen',
  'Ordering link blocked': 'Bestell-Link gesperrt',
  'Decline order': 'Bestellung ablehnen',
  'For here only': 'Nur für hier',
  'Takeaway only': 'Nur zum Mitnehmen',
  'An item is not available for this order method.':
      'Ein Produkt ist für diese Bestellmethode nicht verfügbar.',
  'An option is not available for this order method.':
      'Eine Option ist für diese Bestellmethode nicht verfügbar.',
  'Discounts can only be granted by staff when enabled.':
      'Rabatte müssen im Preis-Funktionspaket aktiviert sein.',
  'A percentage discount cannot exceed 100%.':
      'Ein prozentualer Rabatt darf höchstens 100 % betragen.',
  'Order method': 'Bestellmethode',
  'For here': 'Für hier',
  'To take away': 'Zum Mitnehmen',
  'Switch to dark mode': 'Dark Mode einschalten',
  'Switch to light mode': 'Hellen Modus einschalten',
  'Submit order': 'Bestellung abschicken',
  'Submit order outside product ordering periods?':
      'Außerhalb der Produktzeiten bestellen?',
  'These products are outside their ordering periods. Confirm that they should still be prepared.': 'Diese Produkte liegen außerhalb ihrer Bestellzeiten. Bestätige, dass sie trotzdem zubereitet werden sollen.',
  'This product is outside its ordering periods. Confirm the exception when submitting the order.': 'Dieses Produkt liegt außerhalb seiner Bestellzeiten. Bestätige die Ausnahme beim Abschicken der Bestellung.',
  'You can order up to 20 of each product configuration.':
      'Pro Produkt und Konfiguration sind höchstens 20 Stück möglich.',
  'Account settings': 'Kontoeinstellungen',
  'Current password': 'Aktuelles Passwort',
  'New password': 'Neues Passwort',
  'Repeat new password': 'Neues Passwort wiederholen',
  'Enter your current password.': 'Gib dein aktuelles Passwort ein.',
  'Use at least 12 characters and matching passwords.':
      'Verwende mindestens 12 Zeichen und übereinstimmende Passwörter.',
  'Enter a six-digit PIN.': 'Gib eine sechsstellige PIN ein.',
  'Password changed. Your other sessions were signed out.':
      'Passwort geändert. Deine anderen Sitzungen wurden abgemeldet.',
  'PIN removed.': 'PIN entfernt.',
  'PIN updated.': 'PIN aktualisiert.',
  'Your current password is incorrect.':
      'Dein aktuelles Passwort ist nicht korrekt.',
  'Your account changed. Please try again.':
      'Dein Konto wurde geändert. Bitte versuche es erneut.',
  'Choose another PIN.': 'Diese PIN wird bereits verwendet. Wähle eine andere.',
  'We are reconnecting. Your entries will stay in place.':
      'Wir verbinden dich wieder. Deine Eingaben bleiben erhalten.',
  'Waiting for the server': 'Warten auf den Server',
  'Connection restored': 'Verbindung wiederhergestellt',
  'Available at these times': 'Zu diesen Zeiten bestellbar',
  'Got it': 'Verstanden',
  'Ends on the following day.': 'Endet am Folgetag.',
  'Timezone': 'Zeitzone',
  'Guest ordering is paused. POS orders are still possible and need an extra confirmation.': 'Gastbestellungen sind pausiert. POS-Bestellungen sind weiterhin möglich und müssen zusätzlich bestätigt werden.',
  'Send order while guest ordering is paused?': 'Trotz Bestellpause absenden?',
  'The café is not accepting guest orders right now. This POS order will still be sent to preparation.': 'Die Kaffeebar nimmt gerade keine Gastbestellungen entgegen. Diese POS-Bestellung wird trotzdem an die Zubereitung gesendet.',
  'Send anyway': 'Trotzdem absenden',
  'Guest ordering is closed. Confirm this POS order before sending it.': 'Gastbestellungen sind pausiert. Bestätige diese POS-Bestellung vor dem Absenden.',
  'Outside ordering periods': 'Zurzeit nicht bestellbar',
  'Contains': 'Enthält',
  'Additives and declarations': 'Zusatzstoffe und Hinweise',
  'The café is taking a break.': 'Die Kaffeebar macht eine Pause.',
  'We are not accepting new orders right now.':
      'Wir nehmen gerade keine neuen Bestellungen entgegen.',
  'Products': 'Produkte',
  'Additions awaiting approval': 'Ergänzungen warten auf Annahme',
  'Accept additions': 'Ergänzungen annehmen',
  'Decline additions': 'Ergänzungen ablehnen',
  'A barista must review these additions.':
      'Ein Barista muss über die Ergänzungen entscheiden.',

  'Watch for your pickup code.': 'Achte auf deinen Abholcode.',
  'Option availability': 'Optionen verwalten',
  'Order due soon': 'Bestellung läuft bald ab',
  'Order overdue': 'Bestellung überfällig',

  'Connection interrupted': 'Verbindung unterbrochen',
  'The server is currently unreachable. We are reconnecting automatically. Please keep this window open; your current entries will stay here.': 'Der Server ist gerade nicht erreichbar. Die Verbindung wird automatisch wiederhergestellt. Lass dieses Fenster bitte geöffnet; deine aktuellen Eingaben bleiben erhalten.',
  'Estimated remaining': 'Voraussichtlich noch',
  'Elapsed time': 'Vergangene Zeit',
  'Open tracking': 'Tracking öffnen',
  'New order received': 'Neue Bestellung eingegangen',
  'Order updated': 'Bestellung geändert',
  'Pair a display': 'Anzeige koppeln',
  'Open this single-use link on the display device within 10 minutes.': 'Öffne diesen einmal verwendbaren Link innerhalb von 10 Minuten auf dem Anzeigegerät.',
  'Copy link': 'Link kopieren',
  'Copied': 'Kopiert',
  'Close': 'Schließen',
  'Delete digit': 'Ziffer löschen',
  'No items yet.': 'Noch keine Produkte ausgewählt.',
  'Increase quantity': 'Anzahl erhöhen',
  'Decrease quantity': 'Anzahl verringern',
  'New order': 'Neue Bestellung',
  'PIN digit': 'PIN-Ziffer',
  'Display': 'Anzeige',
  'View': 'Ansehen',
  'In progress': 'In Bearbeitung',
  'Sound off': 'Ton aus',
  'Tap to enable sound': 'Ton freigeben',
  'Account': 'Konto',
  'Quick PIN login': 'PIN-Schnellanmeldung',
  'Your 6-digit PIN': 'Deine sechsstellige PIN',
  'Availability': 'Verfügbarkeit',
  'Tap a product to change availability.':
      'Tippe ein Produkt an, um die Verfügbarkeit zu ändern.',
  'New or updated order': 'Neue oder geänderte Bestellung',
  'Guest is editing…': 'Gast bearbeitet die Bestellung …',
  'Check your browser sound permission.':
      'Prüfe die Tonfreigabe deines Browsers.',
  'Orders': 'Bestellungen',
  'Kitchen': 'Küche',
  'Pickup display': 'Gastraumanzeige',
  'Settings': 'Einstellungen',
  'Sign in': 'Anmelden',
  'Source code': 'Quellcode',
  'Sign out': 'Abmelden',
  'Username': 'Benutzername',
  'Password': 'Passwort',
  'Welcome back': 'Schön, dass du da bist',
  'A good day starts here.': 'Hier beginnt ein guter Tag.',
  'Menu': 'Karte',
  'All': 'Alles',
  'Search menu': 'Karte durchsuchen',
  'Not available': 'Nicht verfügbar',
  'Your order': 'Deine Bestellung',
  'Start with something good.': 'Hier beginnt etwas Gutes.',
  'Choose an item to start an order.':
      'Wähle ein Produkt für eine neue Bestellung.',
  'Add to order': 'Hinzufügen',
  'Optional': 'Optional',
  'Required': 'Pflichtauswahl',
  'Note': 'Notiz',
  'Order note': 'Notiz zur Bestellung',
  'Quantity': 'Anzahl',
  'Send to bar': 'An die Bar senden',
  'Check order again': 'Bestellung erneut prüfen',
  'Order sent': 'Bestellung gesendet',
  'Open receipt': 'Beleg öffnen',
  'Total': 'Gesamt',
  'Free of charge': 'Kostenlos',
  'Waiting': 'Wartend',
  'In the queue': 'In der Warteschlange',
  'In preparation': 'In Zubereitung',
  'Ready for pickup': 'Abholbereit',
  'Accept': 'Annehmen',
  'Decline': 'Ablehnen',
  'Start preparing': 'Zubereitung starten',
  'Mark ready': 'Abholbereit',
  'Collected': 'Abgeholt',
  'Cancel order': 'Bestellung stornieren',
  'Cancel': 'Abbrechen',
  'Confirm': 'Bestätigen',
  'Nothing here yet.': 'Hier ist noch alles ruhig.',
  'New orders will appear automatically.':
      'Neue Bestellungen erscheinen automatisch.',
  'Live': 'Live',
  'Reconnecting…': 'Verbindung wird erneuert …',
  'Retry': 'Erneut versuchen',
  'Update cart': 'Warenkorb aktualisieren',
  'Enable sound': 'Ton aktivieren',
  'Sound on': 'Ton an',
  'Full screen': 'Vollbild',
  'We’re making something good.': 'Wir bereiten etwas Gutes zu.',
  'Watch for your number.': 'Achte auf deine Nummer.',
  'Enjoy your coffee.': 'Lass dir deinen Kaffee schmecken.',
  'Connecting…': 'Verbindung wird hergestellt …',
  'Pairing display…': 'Anzeige wird verbunden …',
  'This device is paired as a pickup display.':
      'Dieses Gerät ist als Gastraumanzeige verbunden.',
  'Choose the required options.': 'Wähle die erforderlichen Optionen.',
  'Review your cart after menu changes.':
      'Prüfe deinen Warenkorb nach Änderungen der Karte.',
  'Your order may have arrived. Retry to check it safely.': 'Deine Bestellung könnte angekommen sein. Prüfe sie durch erneutes Senden.',
  'Guest': 'Gast',
  'POS': 'POS',
  'Preparation board': 'Zubereitungsübersicht',
  'Open administration': 'Verwaltung öffnen',
  'Waiting for acceptance': 'Wartet auf Annahme',
  'Declined': 'Abgelehnt',
  'Cancelled': 'Storniert',
};
String tr(BuildContext context, String key) {
  if (Localizations.localeOf(context).languageCode != 'de') return key;
  final conflict = RegExp(
    r'^Promo code “(.+)” cannot be combined with other promo codes\.$',
  ).firstMatch(key);
  if (conflict != null) {
    return 'Promo-Code „${conflict.group(1)}“ kann nicht mit anderen Promo-Codes kombiniert werden.';
  }
  return translations[key] ?? key;
}

String formatMoney(BuildContext context, int minor, String currency) {
  final formatter = NumberFormat.simpleCurrency(
    locale: Localizations.localeOf(context).languageCode,
    name: currency,
  );
  return formatter.format(minor / math.pow(10, formatter.decimalDigits ?? 2));
}

String formatProductPrice(BuildContext context, int minor, String currency) =>
    minor == 0 ? tr(context, 'free') : formatMoney(context, minor, currency);

String statusLabel(String status) =>
    {
      'pending': 'Waiting for acceptance',
      'accepted': 'In the queue',
      'preparing': 'In preparation',
      'ready': 'Ready for pickup',
      'completed': 'Collected',
      'rejected': 'Declined',
      'cancelled': 'Cancelled',
    }[status] ??
    status;

int currencyMinorUnits(String currency) => math
    .pow(10, NumberFormat.simpleCurrency(name: currency).decimalDigits ?? 2)
    .toInt();
