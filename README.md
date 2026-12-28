# Application Course

A shared grocery list for the web and a native iPhone app with barcode scanning and Live Activities. The offline iPhone list stays separate from the shared household list.

## Pourquoi ce projet ?

J’ai commencé par une liste de courses sur le web pour que plusieurs personnes puissent la compléter ensemble. Ensuite, j’ai voulu retrouver cette simplicité sur iPhone, même sans réseau. Le plus compliqué a été de faire cohabiter les achats hors ligne et les modifications du foyer. Pour l’instant, les deux listes restent séparées. Les articles saisis hors ligne ne sont donc pas envoyés automatiquement au foyer.

Je ne sais pas encore si ce projet intéressera beaucoup de monde. Si vous l’essayez, j’aimerais savoir comment vous faites vos courses à plusieurs et à quel moment la synchronisation vous serait utile.

I started with a shared web list and later built an iPhone version. Offline sync turned out to be harder than I expected. I’m still figuring out how much interest there is, and I’d love to hear how your household shops together.

## Run locally

With Node.js 22 and npm installed, run `npm install` then `npm start`. Open [localhost:3000](http://localhost:3000) and create a test household. Keep the local server on a trusted network. Never share the contents of `data/` or private invitation links.

For iOS 17+, open `ios/Application Course.xcodeproj` in Xcode and run the Application Course scheme. For device builds choose your own signing team and unique bundle identifiers for the app and widget. Use HTTPS for the shared list on a physical phone.

## En français

Installez Node.js 22 puis lancez `npm install` et `npm start` à la racine. Ouvrez [la liste web](http://localhost:3000) et créez un foyer de test. Utilisez un réseau de confiance et gardez le dossier data et les liens privés confidentiels.

Sur iPhone, la liste hors ligne et la liste familiale sont distinctes. Le partage web se fait par lien sans transmettre les invitations à un générateur de QR codes externe. [Guide iPhone](ios/LISEZ-MOI.md).

## Confidentialité / Privacy

Le serveur local écoute uniquement sur cet ordinateur. Les comptes et listes sont enregistrés dans `data/db.json`. Le scanner web charge Quagga depuis unpkg et peut envoyer le code-barres aux services Open Food Facts. Les liens privés donnent accès aux données correspondantes. Gardez-les secrets.

This is a prototype for local use. Treat shared links as credentials. Before hosting, review HTTPS, storage, concurrent writes and rate limits. Never include a household database in a bug report.

## Tests

Run `node --test test.cjs` with Node.js 22 or later. The test uses a disposable database in a temporary directory.

## Licence

[MIT](LICENSE) © 2026 fdesgsqes. Vous pouvez utiliser, modifier et redistribuer le code, y compris à des fins commerciales, en conservant la mention de copyright et le texte de la licence. Les composants tiers restent soumis à leurs licences respectives.
