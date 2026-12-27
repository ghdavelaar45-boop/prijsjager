# Centrale zoekmeting, zonder zoekteksten

De website telt alleen ingediende zoekopdrachten bij Producten en afgeronde zoek-/filteracties in de winkelcatalogi. De meetgegevens bevatten uitsluitend bron, vaste productcategorie en gevonden/geen-resultaat. Zoekteksten, modellen, bezoekers-ID's en IP-adressen gaan niet naar de Analytics Engine. De bestaande uitsluiting van eigen bezoeken blijft gelden. Cloudflare verwerkt bij HTTP-verkeer wel technische verbindingsgegevens. Dit zijn indicatieve acties, geen unieke bezoekers.

## Activeren
1. Het Cloudflare-account heeft geen actieve DNS-zone voor mijnkoophelder.nl. Gebruik daarom voor deze niet-kritieke statistiekdienst uitsluitend de gratis workers.dev-subdomainroute. Verander de DNS, namensservers of hosting van de website niet.
2. Publiceer uitsluitend de Worker in `workers/zoekmeting` met de configuratie uit `wrangler.toml`, met binding `ZOEKMETING` naar dataset `koophelder_zoekmeting`. Geen betaald plan activeren. Bewaar geen API-tokens in Git.
3. Controleer de aparte route `https://koophelder-zoekmeting.ghdavelaar45.workers.dev/api/zoekmeting`: GET HTTP 204 en header X-KoopHelder-Zoekmeting: 1. Controleer of CORS uitsluitend voor de eigen website is toegestaan. Op 27 december 2026 is de Worker rechtstreeks via het dashboard gepubliceerd (versie b59b6dac); de dashboard-HTTP-test gaf 204, de juiste marker en CORS voor de website. De koppeling gebruikt uitsluitend dit exacte HTTPS-pad, zonder credentials. De CSP staat het pad alleen toe op Producten en winkelcatalogi. De Worker is handmatig gepubliceerd, niet via een automatische GitHub-build.
4. Test gevonden/geen-resultaat en controleer de Analytics Engine. Zet het eigen bezoek weer op uitgesloten. Controleer op misbruik; beperk indien nodig op Cloudflare-niveau. Controleer gratis limieten en bewaartermijn. De CORS-check voorkomt gebruik vanuit andere websites, maar is geen authenticatie tegen vervalste serververzoeken.

Indicatieve rapportage via Analytics Engine SQL (gewogen voor eventuele sampling):
```sql
SELECT blob1 AS bron, blob2 AS categorie, blob3 AS resultaat,
       SUM(_sample_interval * double1) AS zoekacties
FROM koophelder_zoekmeting
WHERE timestamp >= NOW() - INTERVAL '1' DAY
GROUP BY bron,categorie,resultaat
ORDER BY zoekacties DESC
```

Uitschakelen: deactiveer uitsluitend deze Workers.dev-route. De website stopt dan automatisch met meten. De gewone Cloudflare Web Analytics-bezoekstatistieken blijven onafhankelijk werken.
