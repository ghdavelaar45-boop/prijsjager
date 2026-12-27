# Centrale zoekmeting, zonder zoekteksten

De website telt alleen ingediende zoekopdrachten bij Producten en afgeronde zoek-/filteracties in de winkelcatalogi. De meetgegevens bevatten uitsluitend bron, vaste productcategorie en gevonden/geen-resultaat. Zoekteksten, modellen, bezoekers-ID's en IP-adressen gaan niet naar de Analytics Engine. De bestaande uitsluiting van eigen bezoeken blijft gelden. Cloudflare verwerkt bij HTTP-verkeer wel technische verbindingsgegevens. Dit zijn indicatieve acties, geen unieke bezoekers.

## Activeren
1. Controleer het bestaande Cloudflare-account, de actieve zone, gratis Workers-plan en Analytics Engine. Controleer de route en of de bestaande website er niet door wordt vervangen.
2. Publiceer uitsluitend de Worker in `workers/zoekmeting` met de configuratie uit `wrangler.toml`, of maak dezelfde Worker aan in het dashboard met binding `ZOEKMETING` naar dataset `koophelder_zoekmeting`. Geen betaald plan activeren. Bewaar geen API-tokens in Git.
3. Controleer via GET /api/zoekmeting: HTTP 204 en header X-KoopHelder-Zoekmeting: 1. De website verzendt alleen bij deze handshake; zonder actieve endpoint blijven zoekacties lokaal.
4. Test gevonden/geen-resultaat met synthetische data en controleer de Analytics Engine. Zet het eigen bezoek weer op uitgesloten. Controleer op misbruik; beperk indien nodig op Cloudflare-niveau. Controleer gratis limieten en bewaartermijn.

Indicatieve rapportage via Analytics Engine SQL (gewogen voor eventuele sampling):
```sql
SELECT blob1 AS bron, blob2 AS categorie, blob3 AS resultaat,
       SUM(_sample_interval * double1) AS zoekacties
FROM koophelder_zoekmeting
WHERE timestamp >= NOW() - INTERVAL '1' DAY
GROUP BY bron,categorie,resultaat
ORDER BY zoekacties DESC
```

Uitschakelen: verwijder uitsluitend de specifieke Worker-route. De website stopt dan automatisch met meten. De gewone Cloudflare Web Analytics-bezoekstatistieken blijven onafhankelijk werken.
