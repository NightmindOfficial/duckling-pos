import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'dart:math' as math;

const translations = <String, String>{
  'Connection interrupted': 'Verbindung unterbrochen',
  'The server is currently unreachable. We are reconnecting automatically. Please keep this window open; your current entries will stay here.':
      'Der Server ist gerade nicht erreichbar. Die Verbindung wird automatisch wiederhergestellt. Lass dieses Fenster bitte geöffnet; deine aktuellen Eingaben bleiben erhalten.',
  'Estimated remaining': 'Voraussichtlich noch',
  'Elapsed time': 'Vergangene Zeit',
  'Open tracking': 'Tracking öffnen',
  'New order received': 'Neue Bestellung eingegangen',
  'Order updated': 'Bestellung geändert',
  'Pair a display': 'Anzeige koppeln',
  'Open this single-use link on the display device within 10 minutes.':
      'Öffne diesen einmal verwendbaren Link innerhalb von 10 Minuten auf dem Anzeigegerät.',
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
  'Your order may have arrived. Retry to check it safely.':
      'Deine Bestellung könnte angekommen sein. Prüfe sie durch erneutes Senden.',
  'Guest': 'Gast',
  'POS': 'POS',
  'Preparation board': 'Zubereitungsübersicht',
  'Open administration': 'Verwaltung öffnen',
  'Waiting for acceptance': 'Wartet auf Annahme',
  'Declined': 'Abgelehnt',
  'Cancelled': 'Storniert',
};
String tr(BuildContext context, String key) =>
    Localizations.localeOf(context).languageCode == 'de'
    ? (translations[key] ?? key)
    : key;
String formatMoney(BuildContext context, int minor, String currency) {
  final formatter = NumberFormat.simpleCurrency(
    locale: Localizations.localeOf(context).languageCode,
    name: currency,
  );
  return formatter.format(minor / math.pow(10, formatter.decimalDigits ?? 2));
}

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
