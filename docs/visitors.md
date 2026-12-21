# Visitor map

The About page loads the historical count once and reuses the snapshot when the map opens. The bundled Natural Earth outlines and periodic updates load on demand. Select a marker with a click, tap, Enter, or Space. Escape dismisses details. Zoom follows the pointer and **Fit world** resets the view. **Use my device location** requests browser permission and keeps the coordinates in memory on the device.

## Public and private views

The public response provides approximate regional totals and a private estimate for the requesting connection. It excludes address lists from every region, even when the underlying record contains them. The local preview reads the public snapshot and does not write visits. It cannot unlock the owner view.

The [owner view](https://evanbartkowski.com/about.html?owner=1#visitor-map) opens a local file picker. Select the private key file, then activate a region. The query parameter displays controls only. The server checks the key for each lookup before reading that region’s addresses. A lookup uses a separate, uncached response and the most recent seven UTC dates. The map shows at most 50 distinct addresses per selected region. Some regions have only older visits or counts recorded before address collection began.

Keep the owner file outside the checkout and out of shared folders. Only load it on the intended HTTPS origin. Anyone holding the file can use the owner view until the key is rotated. The browser keeps it in memory, clears it when the map closes, and locks after ten minutes. **Lock** clears the result and key immediately.

## Deployment and rotation

The `visitorAnalytics` function reads `VISITOR_OWNER_DIGEST` from the ignored `functions/.env.personal-website-7d04c` file. With no digest configured, owner lookups fail closed and the public map still works. For a new installation or key rotation, generate 32 random bytes with a cryptographically secure generator. Save the 64 lowercase hexadecimal characters without a trailing newline as a private file. Set the environment variable to the SHA-256 hex digest of those 64 ASCII characters. Redeploy `functions:visitorAnalytics` to activate the new digest. Keep the key itself out of source control, Hosting, URLs, and logs.

## Data handling

The server deduplicates visits by UTC date using an HMAC of the network address. DNT and Global Privacy Control prevent recording and geolocation. The network estimate uses GeoJS with an IPWho.is fallback. Unavailable geography produces no pin. The map groups recent visits into one-degree cells and also reads older five-degree cells. Network addresses can represent proxies or shared connections.

The named Firestore database `portfolio-visitors` holds daily totals, regional counts, and bounded lists of validated public addresses. Daily deduplication keys have a two-day expiry. The seven-day lookup window limits what the owner view returns. It does not delete historical day documents. Expiration depends on stored expiry fields and Firestore TTL configuration. Browser clients have no direct database access.

Run `npm run test:visitors` with the preview running to check the server and browser using synthetic fixtures. The checks cover public filtering, owner authorization, region isolation, geographic lookup failures, and keyboard and touch interaction.

Further reading includes [GeoJS geolocation API](https://www.geojs.io/docs/v1/endpoints/geo/), [GeoJS privacy](https://www.geojs.io/privacy/), [IPWho.is API](https://ipwhois.io/documentation), [IPWho.is terms](https://ipwhois.io/terms), [Natural Earth public-domain terms](https://www.naturalearthdata.com/about/terms-of-use/), [Firestore TTL](https://cloud.google.com/firestore/docs/ttl).
