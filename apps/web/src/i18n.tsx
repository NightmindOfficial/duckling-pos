import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

export type Locale = 'de' | 'en';
const de: Record<string, string> = {
  'This promo code is disabled.': 'Dieser Promo-Code ist deaktiviert.',
  'This promo code uses a different currency.': 'Dieser Promo-Code gilt für eine andere Währung.',
  'This promo code is not valid yet.': 'Dieser Promo-Code ist noch nicht gültig.',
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
  'This promo code does not reduce the remaining eligible amount.':
    'Dieser Promo-Code reduziert den verbleibenden berechtigten Betrag nicht weiter.',
  'Each promo code can only be used once per order.':
    'Jeder Promo-Code kann pro Bestellung nur einmal verwendet werden.',
  'This promo code is unavailable.': 'Dieser Promo-Code ist nicht verfügbar.',
  'This promo code does not apply to this basket.':
    'Dieser Promo-Code ist auf diesen Warenkorb nicht anwendbar.',
  'Promo codes are applied from top to bottom to the remaining eligible amount.':
    'Promo-Codes werden von oben nach unten auf den jeweils verbleibenden berechtigten Betrag angewendet.',
  'Dine-in discount': 'Für-Hier-Rabatt',
  'An existing order can keep or remove its promo codes. Use a new order to redeem another code.':
    'Bestehende Bestellungen können ihre Promo-Codes behalten oder entfernen. Andere Codes können nur bei einer neuen Bestellung eingelöst werden.',
  'The currency changed. Remove the promo codes or place a separate order.':
    'Die Währung wurde geändert. Entferne die Promo-Codes oder gib eine neue Bestellung auf.',
  'Promo code management': 'Promo-Code-Verwaltung',
  'Combine with other promo codes': 'Mit anderen Promo-Codes kombinierbar',
  'Disabling combination only excludes other promo codes. Order-method and manual discounts still apply.':
    'Wenn deaktiviert, sind nur andere Promo-Codes ausgeschlossen. Bestellmethoden-Rabatte und manuelle Rabatte sind weiterhin möglich.',
  'Promo codes apply in the selected order, then the order-method discount, then manual discounts. Cancelled and declined orders release their redemptions.':
    'Promo-Codes werden in der ausgewählten Reihenfolge angewendet, danach der Bestellmethoden-Rabatt und zuletzt manuelle Rabatte. Stornierte und abgelehnte Bestellungen geben ihre Einlösungen wieder frei.',
  'Eligible order methods': 'Zulässige Bestellmethoden',
  'Automatic order-method discount': 'Automatischer Bestellmethoden-Rabatt',
  'Order-method discount': 'Bestellmethoden-Rabatt',
  'Discounted order method': 'Rabattierte Bestellmethode',
  'Automatically discount orders for one selected order method.':
    'Gewähre automatisch einen Rabatt für eine ausgewählte Bestellmethode.',
  'This main switch pauses both public ordering and invitation links. It does not change their rules.':
    'Dieser Hauptschalter pausiert öffentliche Bestellungen und Einladungslinks. Die jeweiligen Regeln bleiben erhalten.',
  'Choose whose orders you want to configure. The cards always show both effective rules.':
    'Wähle, für welche Bestellungen du die Annahme einstellen möchtest. Beide Karten zeigen dir jederzeit die jeweils wirksamen Regeln.',
  'Opening-hours schedule': 'Zeitplan mit Öffnungszeiten',
  'Access without an invitation is enabled.': 'Zugriff ohne Einladung ist aktiviert.',
  'Public access is disabled under Access.': 'Öffentlicher Zugriff ist unter Zugriff deaktiviert.',
  'Uses separate invitation rules.': 'Verwendet eigene Einladungsregeln.',
  'Follows the public rules.': 'Übernimmt die öffentlichen Regeln.',
  'Public ordering rules': 'Annahme für öffentlichen Zugriff',
  'Invitation ordering rules': 'Annahme über Einladungslinks',
  'Use the public rules for invitations': 'Öffentliche Regeln für Einladungen übernehmen',
  'Changes to public rules also apply to invitations. Turn off sharing above to configure invitations independently.':
    'Änderungen an den öffentlichen Regeln gelten auch für Einladungen. Deaktiviere die Übernahme oben, um Einladungen unabhängig einzustellen.',
  'Edit public rules': 'Öffentliche Regeln bearbeiten',
  'These rules apply only to invitation links. Public opening hours remain independent.':
    'Diese Regeln gelten nur für Einladungslinks. Die öffentlichen Öffnungszeiten bleiben davon unabhängig.',
  'Periods use the business timezone and may cross midnight. Guests see their applicable opening hours in the menu header.':
    'Zeiträume verwenden die Geschäftszeitzone und können über Mitternacht gehen. Gäste sehen die für sie geltenden Öffnungszeiten oben auf der Bestellseite.',
  'For all guest orders': 'Für alle Gastbestellungen',
  'POS orders are confirmed by the barista when submitted. Orders from the guest menu always follow the applicable acceptance rules, even when a team member is signed in.':
    'POS-Bestellungen bestätigt der Barista beim Abschicken. Bestellungen im Gast-Menü folgen immer den jeweiligen Annahmeregeln – auch wenn ein Teammitglied angemeldet ist.',
  Code: 'Code',
  'Description (optional)': 'Beschreibung (optional)',
  'Fixed amount': 'Fester Betrag',
  Percentage: 'Prozentual',
  'The minimum uses the complete basket before discounts. Product restrictions limit the deduction to matching positions.':
    'Der Mindestbestellwert gilt für den gesamten Warenkorb vor Rabatten. Bei einer Produkteinschränkung wird der Rabatt nur auf passende Positionen angewendet.',
  'Ordering access': 'Bestellzugriff',
  'Public ordering': 'Öffentlicher Zugriff',
  'Invitation links': 'Einladungslinks',
  'Separate rules for invitations': 'Eigene Regeln für Einladungen',
  'Pausing guest orders affects both public access and invitation links.':
    'Die Bestellpause gilt für öffentliche Zugriffe und Einladungslinks.',
  'Public access is disabled. Configure it under Access to allow ordering without an invitation.':
    'Öffentlicher Zugriff ist deaktiviert. Unter Zugriff kannst du Bestellungen ohne Einladung freigeben.',
  'Invitation links currently follow the public acceptance rules. Editing a rule below creates separate rules.':
    'Einladungen verwenden derzeit die öffentlichen Annahmeregeln. Wenn du unten eine Regel änderst, werden eigene Regeln angelegt.',
  'Measured average preparation time': 'Bisherige durchschnittliche Zubereitungszeit',
  'No completed preparation times recorded yet.':
    'Bisher sind keine abgeschlossenen Zubereitungszeiten erfasst.',
  'From preparation start to ready, across all recorded orders. Complex orders and workload also affect this average.':
    'Vom Zubereitungsstart bis zur Abholbereitschaft, über alle erfassten Bestellungen. Komplexität und Auslastung beeinflussen diesen Durchschnitt.',
  'Use as target service time': 'Als Ziel-Servicezeit übernehmen',
  minutes: 'Minuten',
  'Promo codes': 'Promo-Codes',
  'Promo code': 'Promo-Code',
  'New promo code': 'Neuer Promo-Code',
  'Edit promo code': 'Promo-Code bearbeiten',
  'Manage promo codes': 'Promo-Codes verwalten',
  'Save promo code': 'Promo-Code speichern',
  'All promo codes': 'Alle Promo-Codes',
  'Promo code settings': 'Promo-Code-Einstellungen',
  'Offer codes with limits, validity periods and product or invitation restrictions.':
    'Erstelle Codes mit Mengenlimits, Gültigkeitszeiträumen und Einschränkungen auf Produkte oder Einladungen.',
  'One code per order. Promo code first, then takeaway discount, then manual discounts. Cancelled and declined orders release their redemption.':
    'Ein Code pro Bestellung. Zuerst wird der Promo-Code angerechnet, danach der To-Go-Rabatt und zuletzt manuelle Rabatte. Stornierte und abgelehnte Bestellungen geben die Einlösung wieder frei.',
  'Codes keep their original conditions on existing orders.':
    'Bestehende Bestellungen behalten ihre ursprünglichen Rabattbedingungen.',
  Conditions: 'Bedingungen',
  Eligibility: 'Einlösbarkeit',
  'Discount type': 'Rabattart',
  'Discount amount': 'Rabattbetrag',
  'Minimum order value': 'Mindestbestellwert',
  'Limit maximum discount': 'Maximalabzug begrenzen',
  'Maximum discount': 'Maximalabzug',
  'Limit redemptions': 'Einlösungen begrenzen',
  'Maximum number of orders': 'Maximale Anzahl an Bestellungen',
  'Valid from (optional)': 'Gültig ab (optional)',
  'Valid until (optional)': 'Gültig bis (optional)',
  'Dates use this device’s timezone. An empty start or end is unlimited.':
    'Datumsangaben verwenden die Zeitzone dieses Geräts. Ein leerer Beginn oder ein leeres Ende ist unbegrenzt.',
  'Applies to': 'Rabatt gilt für',
  'Entire order': 'Gesamte Bestellung',
  'Selected products': 'Ausgewählte Produkte',
  'Who can redeem?': 'Wer darf einlösen?',
  Everyone: 'Alle',
  'Selected invitations': 'Ausgewählte Einladungen',
  'No active invitations.': 'Keine aktiven Einladungen.',
  'Choose at least one product or invitation for each restricted selection.':
    'Wähle für jede Einschränkung mindestens ein Produkt bzw. eine Einladung aus.',
  'No promo codes yet. Create your first code.':
    'Noch keine Promo-Codes. Erstelle deinen ersten Code.',
  redemptions: 'Einlösungen',
  'Delete promo code?': 'Promo-Code löschen?',
  'Existing orders keep their discount. This code can no longer be redeemed.':
    'Bestehende Bestellungen behalten ihren Rabatt. Der Code kann nicht mehr eingelöst werden.',
  'Enter code': 'Code eingeben',
  Apply: 'Anwenden',
  'Applied code': 'Angewendeter Code',
  'Keep code': 'Code behalten',
  'Remove code': 'Code entfernen',
  'The discount will be removed when you save.': 'Der Rabatt wird beim Speichern entfernt.',
  'The promo code requires eligible products and its minimum order value. Update the cart or remove the code.':
    'Für diesen Promo-Code müssen passende Produkte und der Mindestbestellwert im Warenkorb sein. Passe den Warenkorb an oder entferne den Code.',
  'This promo code is invalid, expired or not available for this order.':
    'Dieser Promo-Code ist ungültig, abgelaufen oder für diese Bestellung nicht verfügbar.',
  'Promo codes are not enabled.': 'Promo-Codes sind nicht aktiviert.',
  'The end must be after the start.': 'Das Ende muss nach dem Beginn liegen.',
  'This promo code changed. Reload and try again.':
    'Der Promo-Code wurde geändert. Lade die Daten neu und versuche es erneut.',
  'This code has already been used. Choose another code.':
    'Dieser Code wurde bereits verwendet. Wähle einen anderen Code.',
  'Choose existing products.': 'Wähle vorhandene Produkte aus.',
  'Choose active invitations.': 'Wähle aktive Einladungen aus.',
  'An existing order can keep or remove its promo code. Use a new order to redeem another code.':
    'Du kannst den Promo-Code dieser Bestellung behalten oder entfernen. Ein anderer Code kann nur bei einer neuen Bestellung eingelöst werden.',
  'This category is currently unavailable.': 'Diese Kategorie ist momentan nicht verfügbar.',
  'Link preview': 'Link-Vorschau',
  'Preview title': 'Vorschautitel',
  'Preview description': 'Vorschaubeschreibung',
  'Link preview example': 'Beispiel der Link-Vorschau',
  'Your café website': 'Deine Café-Website',
  'Choose the title and description shown when someone shares a link to your café. Empty fields use the business name and subtitle. Chat apps may cache older previews.':
    'Lege Titel und Beschreibung für geteilte Links zu deiner Kaffeebar fest. Leere Felder verwenden Geschäftsname und Untertitel. Chat-Apps können ältere Vorschauen zwischenspeichern.',
  'PIN sign-in is blocked for this IP for 24 hours. Use your password instead.':
    'Die PIN-Anmeldung ist für diese IP-Adresse 24 Stunden gesperrt. Nutze stattdessen dein Passwort.',
  Access: 'Zugriff',
  'Original proportions': 'Originalformat',
  'Use original': 'Original verwenden',
  'Crop logo': 'Logo zuschneiden',
  'Image could not be loaded.': 'Das Bild konnte nicht geladen werden.',
  'Public menu access': 'Öffentlicher Zugriff auf die Bestellseite',
  'Choose who can open your menu. Personal invitation links work with either access mode.':
    'Lege fest, wer deine Karte öffnen kann. Persönliche Einladungslinks funktionieren in beiden Modi weiterhin.',
  'Allow guests to open the menu without an invitation. Guest ordering must also be enabled to place orders.':
    'Gäste können die Karte ohne Einladung öffnen. Zum Bestellen müssen zusätzlich Gastbestellungen aktiviert sein.',
  'Start with a category': 'Lege zuerst eine Kategorie an',
  'Create your first category below, then add products to it.':
    'Erstelle unten deine erste Kategorie. Anschließend kannst du ihr Produkte hinzufügen.',
  Login: 'Login',
  Accepted: 'Angenommen',
  'No matching orders': 'Keine passenden Bestellungen',
  'Try adjusting or clearing the filters.': 'Passe die Filter an oder setze sie zurück.',
  'Some items are unavailable for this order method.':
    'Einige Positionen sind für diese Bestellmethode nicht verfügbar.',
  'Remove the marked items or choose another order method to save your changes.':
    'Entferne die markierten Positionen oder wähle eine andere Bestellmethode, um die Änderungen zu speichern.',
  'Search orders': 'Bestellungen suchen',
  'Pickup code, order number or product': 'Abholcode, Bestellnummer oder Produkt',
  'All sources': 'Alle Bestellwege',
  'All order methods': 'Alle Bestellmethoden',
  'From date': 'Von Datum',
  'Until date': 'Bis Datum',
  'Dates use the business timezone.': 'Die Datumsfilter verwenden die Zeitzone des Geschäfts.',
  'Apply filters': 'Filter anwenden',
  'Showing {from}–{to} of {total} orders': '{from}–{to} von {total} Bestellungen',
  'Entries per page': 'Einträge pro Seite',
  'History pages': 'Seiten des Bestellverlaufs',
  'Previous page': 'Vorherige Seite',
  'Next page': 'Nächste Seite',
  Page: 'Seite',
  'Page {page} of {pages}': 'Seite {page} von {pages}',
  'The end date must not be before the start date.':
    'Das Enddatum darf nicht vor dem Startdatum liegen.',
  'The categories changed. Reload the page and try again.':
    'Die Kategorien wurden inzwischen geändert. Lade die Seite neu und versuche es erneut.',
  'Project license': 'Projektlizenz',
  'Third-party notices': 'Drittanbieter-Hinweise',
  'The license could not be loaded.': 'Die Lizenz konnte nicht geladen werden.',
  'Change price sign': 'Preisvorzeichen ändern',
  'Move category': 'Kategorie verschieben',
  'Drag categories into menu order. With a keyboard, press Space, use the arrow keys, then Space again.':
    'Ziehe Kategorien in die gewünschte Menüreihenfolge. Mit der Tastatur: Leertaste drücken, mit den Pfeiltasten verschieben und erneut die Leertaste drücken.',
  'Reorder categories using the drag handles on the Products page.':
    'Die Reihenfolge kannst du auf der Produkte-Seite über die Ziehgriffe ändern.',
  License: 'Lizenz',
  'Order restrictions': 'Bestellbeschränkungen',
  'Quantity limits': 'Mengenlimits',
  'Count all configurations and later additions together, per product and order.':
    'Zählt alle Varianten und spätere Ergänzungen eines Produkts pro Bestellung zusammen.',
  'Maximum quantity': 'Maximale Anzahl',
  'No quantity limit': 'Keine Mengenbegrenzung',
  'General limit': 'Allgemeines Limit',
  'Separate limits by order method': 'Eigene Limits je Bestellmethode',
  'Method limits replace the general limit. A disabled method limit means unlimited. The general limit applies when the order methods package is off.':
    'Methodenbezogene Limits ersetzen das allgemeine Limit. Ein ausgeschaltetes Limit bedeutet unbegrenzt. Ohne das Funktionspaket Bestellmethoden gilt das allgemeine Limit.',
  'Quantity limits must be whole numbers between 1 and 1000.':
    'Mengenlimits müssen ganze Zahlen zwischen 1 und 1000 sein.',
  'Maximum per order': 'Maximal pro Bestellung',
  'All configurations combined': 'Alle Varianten zusammen',
  'The quantity limit has been reached. Reduce the quantity in your basket to add another configuration.':
    'Das Mengenlimit ist erreicht. Reduziere die Anzahl im Warenkorb, um eine andere Variante hinzuzufügen.',
  'Quantity limit exceeded': 'Mengenlimit überschritten',
  'Reduce the marked product quantities to continue.':
    'Reduziere die Anzahl der markierten Produkte, um fortzufahren.',
  'Software update': 'Software-Update',
  'Update available': 'Update verfügbar',
  'Your installed version': 'Installierte Version',
  'View update': 'Update ansehen',
  'Release notes': 'Versionshinweise',
  'Read the release notes, finish active orders and download a backup before updating.':
    'Lies die Versionshinweise, schließe aktive Bestellungen ab und lade vor dem Update ein Backup herunter.',
  'Pull and recreate the app in your existing Docker project. Keep its configuration and data volume.':
    'Lade das neue Image und erstelle den App-Container in deinem bestehenden Docker-Projekt neu. Behalte dessen Konfiguration und Datenvolume.',
  'For local mode, add -f compose.local.yaml to both commands. The downloaded update.sh also supports a guarded update with --apply.':
    'Ergänze im lokalen Modus bei beiden Befehlen -f compose.local.yaml. Die mitgelieferte update.sh bietet außerdem ein abgesichertes Update mit --apply.',
  'Update your source installation using the release notes.':
    'Aktualisiere deine Quellcode-Installation anhand der Versionshinweise.',
  'The last check failed. Showing the most recent verified result.':
    'Die letzte Prüfung ist fehlgeschlagen. Angezeigt wird das zuletzt bestätigte Ergebnis.',
  'Update status could not be loaded.': 'Der Update-Status konnte nicht geladen werden.',
  'Checking GitHub and GHCR…': 'GitHub und GHCR werden geprüft…',
  'Update checks are disabled on this server.':
    'Update-Prüfungen sind auf diesem Server deaktiviert.',
  'Source installation: no update repository is configured. Official Docker releases configure this automatically.':
    'Quellcode-Installation: Es ist kein Update-Repository konfiguriert. Offizielle Docker-Releases richten dies automatisch ein.',
  'The first background check will start shortly.':
    'Die erste Hintergrundprüfung startet in Kürze.',
  'No newer version is available in this channel.':
    'In diesem Kanal ist keine neuere Version verfügbar.',
  'A new version is ready to install.': 'Eine neue Version steht zur Installation bereit.',
  'A release is being published. Its channel image is not ready yet.':
    'Eine Version wird gerade veröffentlicht. Das Image ihres Update-Kanals ist noch nicht bereit.',
  'There is no published release in this channel yet.':
    'In diesem Kanal wurde noch keine Version veröffentlicht.',
  'The update source is temporarily unavailable. The server will try again later.':
    'Die Update-Quelle ist vorübergehend nicht erreichbar. Der Server versucht es später erneut.',
  'Update notices run in the background. Installation is started on your Docker host.':
    'Update-Hinweise werden im Hintergrund geprüft. Die Installation startest du auf deinem Docker-Host.',
  Installed: 'Installiert',
  'Update channel': 'Update-Kanal',
  'Latest verified version': 'Neueste bestätigte Version',
  'Last successful check': 'Letzte erfolgreiche Prüfung',
  'Check for updates': 'Nach Updates suchen',
  'Checking…': 'Wird geprüft…',
  'Checked hourly; manual checks are limited to once a minute. Only public release and image metadata are requested.':
    'Automatische Prüfung stündlich, manuell höchstens einmal pro Minute. Abgerufen werden nur öffentliche Release- und Image-Metadaten.',
  'How to install an update': 'So installierst du ein Update',
  'Enable this package to configure the pickup display.':
    'Aktiviere das Paket, um die Gastraumanzeige zu konfigurieren.',
  Placeholders: 'Platzhalter',
  'Core functions': 'Kernfunktionen',
  'Show live pickup codes on a shared screen. Pair screens from the display settings or POS.':
    'Zeige Abholcodes live auf einem gemeinsamen Bildschirm. Kopple Anzeigen über die Einstellungen oder das POS.',
  'Configure pickup display': 'Gastraumanzeige konfigurieren',
  'Automatically decline unanswered orders': 'Unbeantwortete Bestellungen automatisch ablehnen',
  'Decline after (minutes)': 'Ablehnen nach (Minuten)',
  'Only requests still awaiting acceptance expire. Accepted orders continue normally; active guest edits finish first.':
    'Die Frist gilt nur für Bestellungen, die auf Annahme warten. Angenommene Bestellungen laufen weiter; eine laufende Gastbearbeitung wird zunächst abgewartet.',
  'Order confirmation': 'Bestellbestätigung',
  'A full-screen moment after checkout, followed by a smooth transition to live tracking.':
    'Eine Vollbildbestätigung nach dem Abschicken mit fließendem Übergang zum Live-Tracking.',
  'Show success animation': 'Bestätigungsanimation anzeigen',
  'Animation variant': 'Animationsvariante',
  'Coffee ritual': 'Kaffeeritual',
  'Stamped ticket': 'Abgestempelter Bon',
  'Little celebration': 'Kleine Feier',
  'Confirmation background': 'Hintergrund der Bestätigung',
  'Duration (seconds)': 'Dauer (Sekunden)',
  'Show branding': 'Geschäftslogo anzeigen',
  'Show pickup code': 'Abholcode anzeigen',
  'Confirmation heading': 'Überschrift der Bestätigung',
  'Confirmation text': 'Text der Bestätigung',
  'Continue button': 'Weiter-Button',
  'Preview confirmation': 'Bestätigung ansehen',

  'For here is unavailable for these items:':
    '„Für hier“ ist für folgende Produkte nicht verfügbar:',
  'Takeaway is unavailable for these items:':
    '„Zum Mitnehmen“ ist für folgende Produkte nicht verfügbar:',
  'Edit item': 'Position bearbeiten',
  'Remove item': 'Position entfernen',
  'Increase quantity': 'Menge erhöhen',
  'Decrease quantity': 'Menge verringern',
  'Good things are brewing.': 'Da braut sich etwas Gutes.',
  'Your order is on its way to the team.': 'Deine Bestellung ist auf dem Weg zum Team.',
  'Continue to live status': 'Weiter zum Live-Status',
  'Order sent': 'Bestellung abgeschickt',
  'Clear selection': 'Auswahl zurücksetzen',
  'Product property legend': 'Legende der Produkteigenschaften',
  'Dashed icons: this property is possible with an option.':
    'Gestrichelte Icons: Diese Eigenschaft ist über eine Option möglich.',
  'These items cannot share an order method.':
    'Für diese Produkte gibt es keine gemeinsame Bestellmethode.',
  'Edit the marked products or remove them to continue. Your basket stays saved.':
    'Bearbeite die markierten Produkte oder entferne sie, um fortzufahren. Dein Warenkorb bleibt gespeichert.',
  possible: 'möglich',
  'Available for': 'Verfügbar für',
  'Both order methods': 'Beide Bestellmethoden',
  'For here only': 'Nur für hier',
  'Takeaway only': 'Nur zum Mitnehmen',
  'Review product availability and options for your selected order method.':
    'Prüfe die Produkte und Optionen für deine gewählte Bestellmethode.',
  'An item is not available for this order method.':
    'Ein Produkt ist für diese Bestellmethode nicht verfügbar.',
  'An option is not available for this order method.':
    'Eine Option ist für diese Bestellmethode nicht verfügbar.',
  Discount: 'Rabatt',
  'Order discount': 'Bestellrabatt',
  'Takeaway discount': 'To-Go-Rabatt',
  'POS discounts': 'Rabatte im POS',
  'Grant optional percentage or fixed discounts on orders or individual basket positions.':
    'Optionale Prozent- oder Betragsrabatte auf die Bestellung oder einzelne Positionen vergeben.',
  'Automatic takeaway discount': 'Automatischer To-Go-Rabatt',
  'Requires the Prices package.': 'Erfordert das Funktionspaket Preise.',
  Taxes: 'Steuern',
  'Coming soon': 'Demnächst',
  'More tax settings within the Prices package.':
    'Weitere Steuereinstellungen innerhalb des Funktionspakets Preise.',
  'Receipt printing': 'Bondruck',
  'Connect physical receipt printers.': 'Physische Bondrucker anbinden.',
  'Menu and checkout copy': 'Texte für Menü und Bestellprüfung',
  'Use {name} in greetings for the invitation display name. Empty text hides the element.':
    'Nutze {name} in Begrüßungen für den Anzeigenamen der Einladung. Leerer Text blendet das Element aus.',
  'Menu heading': 'Menü-Überschrift',
  'Morning greeting': 'Begrüßung am Morgen',
  'Afternoon greeting': 'Begrüßung am Tag',
  'Evening greeting': 'Begrüßung am Abend',
  'Saved basket hint': 'Hinweis zum gespeicherten Warenkorb',
  'Review heading': 'Überschrift der Bestellprüfung',
  'Review text': 'Text der Bestellprüfung',
  'Order tracker': 'Bestelltracking',
  'Status colours retain their meaning: green for ready/collected and red for cancelled/declined. Editing and sound controls stay available.':
    'Statusfarben behalten ihre Bedeutung: Grün für abholbereit/abgeholt, Rot für storniert/abgelehnt. Bearbeitung und Tonsteuerung bleiben verfügbar.',
  'Card style': 'Kartenstil',
  'Animation size': 'Animationsgröße',
  'Show status animation': 'Statusanimation anzeigen',
  'Show progress ring': 'Fortschrittsring anzeigen',
  'Show approximate preparation time': 'Ungefähre Zubereitungszeit anzeigen',
  'Show status steps': 'Statusschritte anzeigen',
  'Show order details': 'Bestelldetails anzeigen',
  'Show status history': 'Statusverlauf anzeigen',
  'Show receipt button': 'Bon-Button anzeigen',
  'Show new order button': 'Button für neue Bestellung anzeigen',
  'Preview status': 'Vorschaustatus',
  'Status texts': 'Statustexte',
  'Tracking hint': 'Tracking-Hinweis',
  'Order details heading': 'Überschrift der Bestelldetails',
  'Receipt button': 'Bon-Button',
  'New order button': 'Button für neue Bestellung',
  'Edit order button': 'Button zum Bearbeiten',
  'Add more button': 'Button zum Hinzufügen',
  'Status history': 'Statusverlauf',
  'Order methods': 'Bestellmethoden',
  'Order method': 'Bestellmethode',
  'For here': 'Für hier',
  'To take away': 'Zum Mitnehmen',
  'Ask whether an order is for here or to take away. Show the choice on tickets, tracking and receipts.':
    'Bei Bestellungen zwischen „Für hier“ und „Zum Mitnehmen“ wählen. Die Auswahl erscheint auf Tickets, im Tracking und auf Belegen.',
  'Choose whether this order is for here or to take away.':
    'Wähle, ob deine Bestellung für hier oder zum Mitnehmen ist.',
  'Product properties': 'Produkteigenschaften',
  'Filter by properties': 'Nach Eigenschaften filtern',
  'Clear property filters': 'Eigenschaftsfilter zurücksetzen',
  'Products must match all selected properties.':
    'Produkte müssen alle gewählten Eigenschaften erfüllen.',
  'Duplicate product': 'Produkt duplizieren',
  'Archive product': 'Produkt archivieren',
  'Unarchive product': 'Produkt wiederherstellen',
  ' (copy)': ' (Kopie)',
  'Closed category': 'Geschlossene Kategorie',
  'Show opening countdown': 'Countdown bis zur Öffnung anzeigen',
  'Show Signature Picks': 'Signature Picks anzeigen',
  'A compact spotlight at the start of the menu. Products also stay in their categories.':
    'Ein kompakter Blickfang am Anfang der Karte. Die Produkte bleiben auch in ihren Kategorien sichtbar.',
  'Spotlight colour': 'Farbe des Signature-Bereichs',
  'Spotlight style': 'Stil des Signature-Bereichs',
  'Spotlight layout': 'Anordnung der Signature Picks',
  'Spotlight card size': 'Kartengröße der Signature Picks',
  'Spotlight preview': 'Vorschau der Signature Picks',
  'Horizontal scrolling': 'Horizontal scrollen',
  'Maximum featured products': 'Maximale Anzahl an Signature Picks',
  'Show highlight badges': 'Hervorhebungen anzeigen',
  'Show spotlight symbol': 'Symbol des Signature-Bereichs anzeigen',
  'Show spotlight images': 'Bilder der Signature Picks anzeigen',
  'Show spotlight descriptions': 'Beschreibungen der Signature Picks anzeigen',
  Regular: 'Normal',
  'Move option group': 'Optionsgruppe verschieben',
  'Move option': 'Option verschieben',
  'Delete product': 'Produkt löschen',
  'Delete category': 'Kategorie löschen',
  'Delete permanently': 'Endgültig löschen',
  'This permanently removes the entry from the menu. Existing orders and receipts keep their saved details.':
    'Der Eintrag wird dauerhaft aus der Karte entfernt. Bestehende Bestellungen und Belege behalten ihre gespeicherten Angaben.',
  'This category contains products. Deleting it also deletes all of these products:':
    'Diese Kategorie enthält Produkte. Beim Löschen werden auch alle folgenden Produkte gelöscht:',
  'Delete the category and all products inside it':
    'Kategorie und alle darin enthaltenen Produkte löschen',
  'The category contents changed. Please refresh before deleting.':
    'Der Inhalt der Kategorie wurde geändert. Bitte aktualisiere die Ansicht vor dem Löschen.',
  'The menu has changed. Please refresh before deleting.':
    'Die Karte wurde geändert. Bitte aktualisiere die Ansicht vor dem Löschen.',
  'You can order up to 20 of each product configuration.':
    'Pro Produkt und Konfiguration sind höchstens 20 Stück möglich.',
  'Select the tags that apply to this product or option.':
    'Wähle die passenden Zusatzangaben für dieses Produkt oder diese Option.',
  'Product tags': 'Zusatzangaben',
  'Choose image focus': 'Bildausschnitt wählen',
  'Drag the image to choose the focus. Pinch or use the slider to zoom.':
    'Verschiebe das Bild, um den Fokus zu wählen. Zoome mit zwei Fingern oder dem Regler.',
  'Image crop': 'Bildausschnitt',
  Zoom: 'Zoom',
  'Aspect ratio': 'Seitenverhältnis',
  'Saving image…': 'Bild wird gespeichert …',
  'Use crop': 'Ausschnitt übernehmen',
  'Choose an image up to 15 MB.': 'Wähle ein Bild mit höchstens 15 MB.',
  'Adjust image focus': 'Bildausschnitt anpassen',
  'Product highlights': 'Hervorhebungen',
  New: 'Neu',
  Bestseller: 'Bestseller',
  Limited: 'Limitiert',
  'Selected for you': 'Für dich ausgewählt',
  'Available at these times': 'Zu diesen Zeiten bestellbar',
  'Opens in': 'Öffnet in',
  'Ordering opens now.': 'Bestellungen sind jetzt möglich.',
  'These ordering periods do not overlap. Please ask the team.':
    'Die Bestellzeiträume überschneiden sich nicht. Bitte frage beim Team nach.',
  'This section is taking a break.': 'Diese Kategorie macht gerade eine Pause.',
  'Browse the products below. You can order them when this section opens.':
    'Du kannst dir die Produkte bereits ansehen. Zum Bestellen steht diese Kategorie nach der Öffnung bereit.',
  'We are reconnecting. Your entries will stay in place.':
    'Wir verbinden dich wieder. Deine Eingaben bleiben erhalten.',
  'We could not reconnect. Please reload the page to try again.':
    'Die Verbindung konnte nicht wiederhergestellt werden. Bitte lade die Seite neu.',
  'Connection interrupted. Reload the page to reconnect.':
    'Verbindung unterbrochen. Lade die Seite neu, um die Verbindung wiederherzustellen.',
  'Waiting for the server': 'Warten auf den Server',
  'Connection restored': 'Verbindung wiederhergestellt',
  'You can continue.': 'Du kannst weitermachen.',
  'Orders today': 'Bestellungen heute',
  'Collected today': 'Heute abgeholt',
  Overdue: 'Überfällig',
  'Average preparation': 'Ø Zubereitungszeit',
  'Order value today': 'Bestellwert heute',
  'Cancelled / declined today': 'Heute storniert / abgelehnt',
  'Last seven days': 'Letzte sieben Tage',
  'Popular today': 'Heute beliebt',
  'Your most ordered products will appear here.':
    'Hier erscheinen die heute am häufigsten bestellten Produkte.',
  'Order sources today': 'Bestellwege heute',
  Guests: 'Gäste',
  'Preparation time is measured from preparation start to ready for pickup. Cancelled and declined orders are excluded from popular products and order value.':
    'Die Zubereitungszeit wird vom Beginn bis zur Abholbereitschaft gemessen. Stornierte und abgelehnte Bestellungen zählen nicht für beliebte Produkte und Bestellwert.',
  'Order value uses the current currency and does not represent collected payments.':
    'Der Bestellwert bezieht sich auf die aktuelle Währung und zeigt keine vereinnahmten Zahlungen.',
  Add: 'Hinzufügen',
  Theme: 'Theme',
  'Appearance sections': 'Gestaltungsbereiche',
  'Feature packages': 'Funktionspakete',
  Prices: 'Preise',
  'Enable only the workflows your café needs. More packages can be added here later.':
    'Aktiviere die Abläufe, die dein Café benötigt. Weitere Funktionspakete können später ergänzt werden.',
  'Show prices, calculate order totals and include prices on receipts. No payment is collected.':
    'Preise anzeigen, Bestellsummen berechnen und Preise auf Belegen ausgeben. Es wird keine Zahlung abgewickelt.',
  Enabled: 'Aktiviert',
  Disabled: 'Deaktiviert',
  'Guest placeholders': 'Gast-Platzhalter',
  Placeholder: 'Platzhalter',
  'Empty basket': 'Leerer Warenkorb',
  'Invitation required': 'Einladung erforderlich',
  'Guest ordering paused': 'Gastbestellungen pausiert',
  'Leave a text empty to hide it. English text falls back to the German text when empty.':
    'Lass einen Text leer, um ihn auszublenden. Ohne englischen Text wird auch auf Englisch der deutsche Text angezeigt.',
  'Heading (German)': 'Überschrift (Deutsch)',
  'Heading (English)': 'Überschrift (Englisch)',
  'Text (German)': 'Text (Deutsch)',
  'Text (English)': 'Text (Englisch)',
  Symbol: 'Symbol',
  Coffee: 'Kaffee',
  Basket: 'Warenkorb',
  Invitation: 'Einladung',
  Clock: 'Uhr',
  Search: 'Suche',
  Style: 'Darstellung',
  'Soft background': 'Sanfter Hintergrund',
  Minimal: 'Minimal',
  Alignment: 'Ausrichtung',
  'Outside opening hours': 'Außerhalb der Öffnungszeiten',
  'Show a notice when guest ordering is closed':
    'Hinweis anzeigen, wenn keine Gastbestellungen angenommen werden',
  'The notice fills the display when there are no active orders. Otherwise it appears above the order panels. It also follows manual ordering pauses.':
    'Ohne aktive Bestellungen füllt der Hinweis die Anzeige. Andernfalls steht er oberhalb der Bestellbereiche. Er berücksichtigt auch manuelle Bestellpausen.',
  'Closed heading (German)': 'Pausenüberschrift (Deutsch)',
  'Closed heading (English)': 'Pausenüberschrift (Englisch)',
  'Closed text (German)': 'Pausentext (Deutsch)',
  'Closed text (English)': 'Pausentext (Englisch)',
  'We are not accepting new orders right now.':
    'Wir nehmen gerade keine neuen Bestellungen entgegen.',
  'Ordering periods': 'Bestellzeiträume',
  'Outside ordering periods': 'Zurzeit nicht bestellbar',
  'Available during these periods. Periods may touch, but cannot overlap.':
    'In diesen Zeiträumen bestellbar. Zeiträume dürfen aneinandergrenzen, sich aber nicht überlappen.',
  'Without periods, this is available at any time. Product and category periods must both match. Overnight periods end on the following day.':
    'Ohne Zeiträume jederzeit bestellbar. Die Zeiträume von Produkt und Kategorie müssen beide zutreffen. Zeiträume über Mitternacht enden am Folgetag.',
  'Availability periods overlap or have identical start and end times.':
    'Bestellzeiträume überlappen sich oder haben dieselbe Start- und Endzeit.',
  'Edit category': 'Kategorie bearbeiten',
  'Food information': 'Lebensmittelinformationen',
  Contains: 'Enthält',
  Allergens: 'Allergene',
  'Additives and declarations': 'Zusatzstoffe und Hinweise',
  'Additional declaration': 'Zusätzlicher Hinweis',
  'For example: contains quinine': 'Zum Beispiel: chininhaltig',
  'Declare ingredients always present in the product here. Put ingredients added by an option on that option; selected options are combined automatically.':
    'Trage hier Zutaten ein, die immer im Produkt enthalten sind. Zutaten einer Option gehören zur jeweiligen Option; die Angaben werden bei der Auswahl zusammengeführt.',
  'Use the recipe and supplier declarations. Do not mark missing information as allergen-free. Name the specific grain or nut and add any other required declarations.':
    'Nutze Rezeptur und Lieferantenangaben. Fehlende Angaben bedeuten nicht allergenfrei. Benenne die konkrete Getreide- oder Nusssorte und ergänze weitere erforderliche Hinweise.',
  'Guest ordering is closed. Confirm this POS order before sending it.':
    'Gastbestellungen sind pausiert. Bestätige diese POS-Bestellung vor dem Absenden.',
  'Additions declined': 'Ergänzungen abgelehnt',
  'Add more': 'Mehr hinzufügen',
  'Already ordered': 'Bereits bestellt',
  'Note for additions': 'Notiz zu den Ergänzungen',
  'Request additions': 'Ergänzungen anfragen',
  'Additions awaiting approval': 'Ergänzungen warten auf Annahme',
  'Additions accepted': 'Ergänzungen angenommen',
  'Additions declined — your original order continues.':
    'Ergänzungen abgelehnt – deine ursprüngliche Bestellung wird weiter zubereitet.',
  'Your original order stays unchanged. Additions need barista approval. Your order cannot be marked ready while you add items.':
    'Deine ursprüngliche Bestellung bleibt bestehen. Ein Barista muss die Ergänzungen annehmen. Während du ergänzt, kann die Bestellung nicht als abholbereit markiert werden.',
  'Your order is ready and can no longer be changed.':
    'Deine Bestellung ist abholbereit und kann nicht mehr geändert werden.',
  'Guest ordering interface': 'Bestellinterface für Gäste',
  'POS interface': 'POS-Interface',
  'Reset appearance': 'Gestaltung zurücksetzen',
  'Show welcome section': 'Begrüßungsbereich anzeigen',
  'Welcome heading': 'Begrüßungsüberschrift',
  'Welcome text': 'Begrüßungstext',
  'Product layout': 'Produktansicht',
  Grid: 'Raster',
  List: 'Liste',
  'Columns on large screens': 'Spalten auf großen Bildschirmen',
  Spacing: 'Abstände',
  Comfortable: 'Großzügig',
  Compact: 'Kompakt',
  'Text size': 'Textgröße',
  'Product card style': 'Stil der Produktkarten',
  Outlined: 'Mit Umrandung',
  'Soft shadow': 'Dezenter Schatten',
  'Page background': 'Seitenhintergrund',
  'Warm white': 'Warmes Weiß',
  White: 'Weiß',
  'Theme tint': 'Heller Theme-Farbton',
  'Image shape': 'Bildformat',
  Landscape: 'Querformat',
  Square: 'Quadratisch',
  'Navigation style': 'Navigation',
  'Labels and icons': 'Symbole und Beschriftungen',
  'Compact icons': 'Kompakte Symbole',
  'Show product images': 'Produktbilder anzeigen',
  'Show product descriptions': 'Produktbeschreibungen anzeigen',
  'Show search': 'Suche anzeigen',
  'Show category filters': 'Kategoriefilter anzeigen',
  'Show product count': 'Anzahl der Produkte anzeigen',
  'Show prices on product cards': 'Preise auf Produktkarten anzeigen',
  'Use category colours': 'Kategoriefarben verwenden',
  'Show clock in staff header': 'Uhrzeit in der POS-Kopfzeile anzeigen',
  'Layout preview': 'Layout-Vorschau',
  Columns: 'Spalten',
  Product: 'Produkt',
  'Layout and presentation of the guest menu, on desktop and mobile.':
    'Ansicht und Darstellung der Gästekarte auf großen und kleinen Bildschirmen.',
  'Product grid and navigation for staff. Touch targets stay accessible.':
    'Produktraster und Navigation für das Team. Bedienelemente bleiben gut per Touch erreichbar.',
  'Ambient display animation': 'Dezente Animation im Hintergrund',
  'Display languages': 'Sprachen der Gastraumanzeige',
  'Rotate display languages': 'Sprachen automatisch wechseln',
  'Language interval (seconds)': 'Sprachwechsel nach (Sekunden)',
  'Display title (English)': 'Überschrift (Englisch)',
  'Display subtitle (English)': 'Untertitel (Englisch)',
  'Display footer (English)': 'Fußzeile (Englisch)',
  'System text fades between the selected languages. Add English versions of your custom display text below; empty fields keep the original text.':
    'Die Anzeigetexte blenden weich zwischen den gewählten Sprachen über. Eigene Texte kannst du unten auf Englisch ergänzen. Leere Felder übernehmen den ursprünglichen Text.',
  'The currency changed. Please place a separate order.':
    'Die Währung wurde geändert. Bitte gib eine separate Bestellung auf.',
  'This order is full. Please place a separate order.':
    'Diese Bestellung ist voll. Bitte gib eine separate Bestellung auf.',
  'Review the requested additions before marking this order ready.':
    'Bitte entscheide über die Ergänzungen, bevor du diese Bestellung als abholbereit markierst.',

  Default: 'Standard',
  Edit: 'Bearbeiten',
  Orders: 'Bestellungen',
  'Backup failed.': 'Die Sicherung ist fehlgeschlagen.',
  'Choose a service time between 0.1 and 120 minutes.':
    'Bitte wähle eine Servicezeit zwischen 0,1 und 120 Minuten.',
  'Watch for your pickup code.': 'Achte auf deinen Abholcode.',

  'Pickup codes': 'Abholcodes',
  'Pickup code': 'Abholcode',
  'Order number': 'Bestellnummer',
  'Show order number': 'Bestellnummer anzeigen',
  'Pickup code mode': 'Abholcode-Modus',
  Numbers: 'Nummern',
  Phrases: 'Phrasen',
  'Number of digits': 'Anzahl der Stellen',
  'Reset numbers': 'Nummern zurücksetzen',
  Never: 'Nicht zurücksetzen',
  Hourly: 'Stündlich',
  Daily: 'Täglich',
  Weekly: 'Wöchentlich',
  'Default prefix': 'Standardpräfix',
  'POS prefix': 'Präfix für POS-Bestellungen',
  'Guest invitation prefix': 'Präfix für Gastbestellungen',
  'Use a specific prefix': 'Eigenes Präfix verwenden',
  'Inherits the default prefix.': 'Übernimmt das Standardpräfix.',
  'Leave empty for no prefix.': 'Für kein Präfix leer lassen.',
  'An invitation-specific prefix overrides the guest prefix, which overrides the global default.':
    'Ein eigenes Einladungspräfix hat Vorrang vor dem Gastpräfix und dem globalen Standard.',
  'Edit invitation prefixes': 'Präfixe bei den Einladungen bearbeiten',
  'Example pickup code': 'Beispiel-Abholcode',
  'Phrase list': 'Phrasenliste',
  'Phrase language': 'Sprache der Phrasen',
  Cities: 'Städte',
  'Pickup codes are reusable. Every order also keeps a unique permanent order number.':
    'Abholcodes können wiederverwendet werden. Jede Bestellung erhält zusätzlich eine eindeutige, dauerhafte Bestellnummer.',
  'Resets follow the business timezone; weeks start on Monday. Numbers wrap to zero and skip codes still in use.':
    'Zurücksetzen gilt in der Geschäftszeitzone; die Woche beginnt montags. Nach dem Überlauf geht es bei 0 weiter. Aktive Codes werden übersprungen.',
  'Prefixes are disabled for phrases. Each phrase is used once per round, in random order, and never assigned to two active orders.':
    'Im Phrasenmodus sind Präfixe deaktiviert. Jede Phrase wird pro Runde einmal zufällig vergeben, niemals an zwei gleichzeitig aktive Bestellungen.',
  'Preparation estimates': 'Zubereitungszeit',
  'Target service time (minutes)': 'Angepeilte Servicezeit (Minuten)',
  'The base time for a simple order. Estimates account for batch size, product variety, options, notes and other orders awaiting preparation. Repeated items share work.':
    'Die Grundzeit für eine einfache Bestellung. Mengen, Produktvielfalt, Optionen, Notizen und die laufende Zubereitungslast fließen in die Schätzung ein. Gleiche Artikel werden gebündelt.',
  'An estimate is not a deadline or a guarantee. It is refreshed when preparation starts and does not change as other orders progress.':
    'Die Zeit ist eine Orientierung. Sie wird beim Zubereitungsstart aktualisiert und bleibt danach stabil.',
  'Display name': 'Anzeigename',
  'Invitation pickup prefix': 'Abholpräfix dieser Einladung',
  'Optional. Used to greet the guest; leave empty to hide the greeting.':
    'Optional für die Begrüßung. Ohne Anzeigenamen wird keine Begrüßung eingeblendet.',
  'Inherits the guest prefix or global default.':
    'Übernimmt das Gastpräfix oder den globalen Standard.',
  'Prefixes are disabled in phrase mode.': 'Im Phrasenmodus sind Präfixe deaktiviert.',
  'Edit invitation': 'Einladung bearbeiten',
  'Pickup prefix': 'Abholpräfix',
  'No prefix': 'Kein Präfix',
  'Good morning': 'Guten Morgen',
  'Good afternoon': 'Guten Tag',
  'Good evening': 'Guten Abend',
  min: 'Min.',
  'Preparation is continuing. Thank you for your patience.':
    'Die Zubereitung läuft. Danke für deine Geduld.',
  'Pickup notification sound on': 'Abholbenachrichtigung an',
  'Enable pickup notification sound': 'Abholbenachrichtigung aktivieren',
  'Catalog management': 'Produktverwaltung',
  'Search products': 'Produkte suchen',
  'Name or description': 'Name oder Beschreibung',
  'All categories': 'Alle Kategorien',
  'Product status': 'Produktstatus',
  'Active products': 'Aktive Produkte',
  'All statuses': 'Alle Status',
  'Product editor': 'Produkt bearbeiten',
  'Product details': 'Stammdaten',
  'Option groups': 'Optionsgruppen',
  'Option name': 'Name der Option',
  'Enter a product name, category and valid price.':
    'Bitte gib einen Produktnamen, eine Kategorie und einen gültigen Preis ein.',
  'Check option names, prices, selection limits and defaults.':
    'Bitte prüfe Namen, Preise, Auswahlgrenzen und Vorauswahl der Optionen.',
  'A short description for the guest menu': 'Kurze Beschreibung für die Gästekarte',
  'Remove image': 'Bild entfernen',
  'Archived products stay in order history and are hidden from the menu.':
    'Archivierte Produkte bleiben im Verlauf erhalten und werden in der Karte ausgeblendet.',
  'Group choices such as size, milk or extras. Defaults are optional.':
    'Gruppiere beispielsweise Größe, Milch oder Extras. Eine Vorauswahl ist optional.',
  'No options needed? This product is ready to save.':
    'Dieses Produkt benötigt keine Optionen und kann gespeichert werden.',
  'Guests may skip this group.': 'Diese Gruppe ist für Gäste optional.',
  'Guests must choose at least the minimum number of options.':
    'Gäste müssen mindestens die festgelegte Anzahl auswählen.',
  'Remove group': 'Gruppe entfernen',
  'Remove option': 'Option entfernen',
  'All eligible pickup codes are in use. Please finish an order or try again shortly.':
    'Alle derzeit möglichen Abholcodes sind vergeben. Bitte schließe eine Bestellung ab oder versuche es gleich erneut.',
  'An option is no longer available. Please review your cart.':
    'Eine Option ist nicht mehr verfügbar. Bitte prüfe deinen Warenkorb.',
  'Clear filters': 'Filter zurücksetzen',
  'Option availability': 'Optionen verwalten',
  'Order due soon': 'Bestellung läuft bald ab',
  'Order overdue': 'Bestellung überfällig',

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
  'Staff sign in': 'Login',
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
  'Times use the business timezone. Overnight periods continue into the following day. Guests can view these opening hours in the shop header.':
    'Es gilt die Zeitzone des Geschäfts. Zeiträume über Mitternacht laufen am Folgetag weiter. Gäste können diese Öffnungszeiten im Header der Bestellseite ansehen.',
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
Object.assign(de, {
  'Mon–Thu': 'Mo–Do',
  'Test order': 'Testbestellung',
  'Show on guest product cards': 'Auf Produktkarten im Gast-Menü anzeigen',
  'Apply automatically': 'Automatisch hinzufügen',
  'Added when all conditions are met. Customers cannot remove automatic codes.':
    'Wird hinzugefügt, sobald alle Bedingungen erfüllt sind. Automatische Codes können Gäste nicht entfernen.',
  'Show a promo badge on eligible guest products and offer the code in their configurator.':
    'Zeigt ein Promo-Tag bei passenden Produkten im Gast-Menü und bietet den Code im Konfigurator an.',
  'Automatically applied': 'Automatisch angewendet',
  'Applied automatically when eligible': 'Wird bei erfüllten Bedingungen automatisch angewendet',
  'Apply this promo code': 'Diesen Promo-Code anwenden',
  Promo: 'Promo',
  'The code stays selected and has no effect for the other order method.':
    'Der Code bleibt ausgewählt und hat bei der anderen Bestellmethode keine Wirkung.',
  'Only to take away': 'Nur zum Mitnehmen',
  'Only for here': 'Nur für hier',
});
Object.assign(de, {
  'Products and categories': 'Produkte und Kategorien',
  'Entire category': 'Ganze Kategorie',
  'Entire category, including future products':
    'Ganze Kategorie, einschließlich zukünftiger Produkte',
  'Choose at least one product or category, and an invitation for each restricted selection.':
    'Wähle mindestens ein Produkt oder eine Kategorie und bei eingeschränktem Zugriff mindestens eine Einladung.',
  'Your existing codes stay selected.': 'Deine bisherigen Codes bleiben ausgewählt.',
  'The matching products are already free. No discount is needed.':
    'Die passenden Produkte sind bereits gratis. Ein Rabatt ist nicht nötig.',
  'Codes apply in the displayed order. Automatic codes stay selected.':
    'Codes gelten in der gezeigten Reihenfolge. Automatische Codes bleiben ausgewählt.',
});
Object.assign(de, {
  Dashboard: 'Dashboard',
  '404 page': '404-Seite',
  Compass: 'Kompass',
  Sparkles: 'Funkeln',
  Orbit: 'Umlaufbahn',
  Searching: 'Suchbewegung',
  Floating: 'Schwebend',
  'Show 404 code': '404 anzeigen',
  'Button label (German)': 'Button-Text (Deutsch)',
  'Button label (English)': 'Button-Text (Englisch)',
  'Team management': 'Teamverwaltung',
  'Page not found': 'Seite nicht gefunden',
  'Nothing brewing here.': 'Hier brüht gerade nichts.',
  'This page does not exist, or the link is no longer up to date.':
    'Diese Seite gibt es nicht oder der Link ist nicht mehr aktuell.',
  'Back to menu': 'Zur Karte',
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
