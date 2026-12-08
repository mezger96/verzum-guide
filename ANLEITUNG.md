# Verzum-Guide als eigene Webseite – Anleitung für Kevin

Alles ist kostenlos. Du klickst nur die Konten zusammen, den Rest macht Claude.
**Wichtig:** Geheime Schlüssel (Discord „Client Secret“, Supabase „service_role“/„secret“) gibst du nie an Claude oder in den Chat. Die trägst du nur direkt bei Supabase ein.

## Schritt 1 – GitHub (hier liegt die Webseite)
1. Auf https://github.com/signup ein Konto anlegen (Benutzername wird Teil der Adresse, z. B. `kevin.github.io`).
2. Oben rechts **+ → New repository**. Name: `verzum-guide`, **Public** auswählen, Haken bei **Add a README file**, dann **Create repository**.
3. GitHub mit Claude verbinden: https://claude.ai/connect-github
4. Claude Bescheid geben. Claude lädt die Seite hoch und schaltet GitHub Pages ein.
   Die Adresse ist dann `https://DEINNAME.github.io/verzum-guide/`.

## Schritt 2 – Supabase (hier wird der Stand gespeichert)
1. Auf https://supabase.com mit „Continue with GitHub“ anmelden.
2. **New project**: Name `verzum-guide`, ein Datenbank-Passwort ausdenken (nur für dich, nicht weitergeben), Region **Central EU (Frankfurt)**, **Create**.
3. Links **SQL Editor** öffnen, den Inhalt von `supabase.sql` komplett einfügen, **Run**. Es sollte „Success“ erscheinen.
4. Links **Project Settings → API** (bzw. „Data API“/„API Keys“): Kopiere die **Project URL** (`https://….supabase.co`) und den **anon public** bzw. **publishable** Schlüssel und schick beide an Claude. Diese zwei sind öffentlich, das ist okay.

## Schritt 3 – Discord-Anmeldung
1. Bei Supabase links **Authentication → Sign In / Providers → Discord** öffnen. Dort steht eine **Callback URL** (`https://….supabase.co/auth/v1/callback`). Kopieren.
2. https://discord.com/developers/applications öffnen, **New Application**, Name z. B. `Verzum Guide`.
3. Links **OAuth2**: bei **Redirects** die Callback URL von Supabase einfügen, speichern.
4. Auf derselben Seite **Client ID** kopieren und bei **Client Secret** auf **Reset Secret** klicken und kopieren.
5. Zurück bei Supabase (Discord-Provider): **Enable** einschalten, Client ID und Client Secret einfügen, **Save**.

## Schritt 4 – Webseiten-Adresse bei Supabase eintragen
Supabase → **Authentication → URL Configuration**:
- **Site URL**: `https://DEINNAME.github.io/verzum-guide/`
- **Redirect URLs** → Add: `https://DEINNAME.github.io/verzum-guide/**`

## Schritt 5 – Testen und deinen Stand übernehmen
1. Die Seite öffnen, links **Mit Discord anmelden**.
2. Links **Sicherung laden** → Datei `kevin_sicherung_2026-12-08.json` wählen. Dann sind dein Stand und deine Preise drin.
3. Freunden einfach den Link schicken. Jeder meldet sich mit Discord an, trägt seine eigenen Preise ein und sieht auf der Seite „Freunde“ den Stand der anderen.

## Gut zu wissen
- Jeder kann nur sein eigenes Profil ändern. Alle, die angemeldet sind, sehen die Profile der anderen auf der Freunde-Seite.
- Ohne Anmeldung funktioniert der Guide auch, speichert dann aber nur im jeweiligen Browser.
- Kostenlose Supabase-Projekte schlafen ein, wenn eine Woche niemand die Seite benutzt. Dann im Supabase-Dashboard auf „Restore“ klicken.
- Vor dem Teilen: beim Verzum-Team nachfragen, ob die Wiki-Bilder öffentlich genutzt werden dürfen.
