-- StormReady SC analysis queries (SQLite). Run: sqlite3 data/stormready.db < sql/analysis.sql

-- 1. South Carolina counties ranked by modeled risk, with people at stake
SELECT c.name, r.risk_tier, ROUND(r.risk_prob, 3) AS risk_prob,
       ROUND(r.expected_decl_per_decade, 2) AS exp_decl_per_decade,
       c.population, ROUND(c.dist_coast_km) AS km_to_coast
FROM risk_scores r JOIN counties c USING (fips)
WHERE c.state_fips = '45'
ORDER BY r.risk_prob DESC, r.expected_decl_per_decade DESC;

-- 2. Population living in each risk tier (SC)
SELECT r.risk_tier, COUNT(*) AS counties, SUM(c.population) AS people,
       ROUND(100.0 * SUM(c.population) / (SELECT SUM(population) FROM counties WHERE state_fips = '45'), 1) AS pct_of_state
FROM risk_scores r JOIN counties c USING (fips)
WHERE c.state_fips = '45'
GROUP BY r.risk_tier ORDER BY MIN(r.risk_prob) DESC;

-- 3. Every hurricane-strength fix inside a South Carolina bounding box, by storm
SELECT s.name, s.year, MAX(t.wind_kt) AS peak_wind_kt_in_sc_box, MIN(t.pressure_mb) AS min_pressure_mb,
       MAX(CASE WHEN t.record_id = 'L' THEN 1 ELSE 0 END) AS made_landfall_in_box
FROM track_points t JOIN storms s USING (storm_id)
WHERE t.lat BETWEEN 32.0 AND 35.2 AND t.lon BETWEEN -83.4 AND -78.5 AND t.wind_kt >= 64
GROUP BY s.storm_id ORDER BY peak_wind_kt_in_sc_box DESC, s.year DESC
LIMIT 15;

-- 4. Storms near SC per decade, with a running total (window functions)
WITH near_sc AS (
    SELECT DISTINCT t.storm_id, s.year
    FROM track_points t JOIN storms s USING (storm_id)
    WHERE t.lat BETWEEN 31.0 AND 36.2 AND t.lon BETWEEN -84.4 AND -77.5 AND t.wind_kt >= 34
)
SELECT (year / 10) * 10 AS decade, COUNT(*) AS storms,
       SUM(COUNT(*)) OVER (ORDER BY (year / 10) * 10) AS running_total,
       ROUND(AVG(COUNT(*)) OVER (ORDER BY (year / 10) * 10 ROWS BETWEEN 2 PRECEDING AND CURRENT ROW), 1) AS avg_3_decades
FROM near_sc GROUP BY decade ORDER BY decade;

-- 5. Where the model and history disagree most (SC): high modeled risk, few past declarations, or the reverse
SELECT c.name, ROUND(r.expected_decl_per_decade * 6.4, 1) AS modeled_decl_1953_2016,
       c.fema_hurricane_decl AS actual_decl,
       ROUND(c.fema_hurricane_decl - r.expected_decl_per_decade * 6.4, 1) AS residual
FROM risk_scores r JOIN counties c USING (fips)
WHERE c.state_fips = '45'
ORDER BY ABS(residual) DESC LIMIT 10;

-- 6. Rank each SC county within the Southeast coast states by exposure (window function)
SELECT name, state, hu_rate_200km, rnk FROM (
    SELECT c.name, c.state, e.hu_rate_200km,
           RANK() OVER (ORDER BY e.hu_rate_200km DESC) AS rnk, c.state_fips
    FROM county_exposure e JOIN counties c USING (fips)
    WHERE e.window = 'current' AND c.state_fips IN ('12','13','45','37','51')
) WHERE state_fips = '45' ORDER BY rnk LIMIT 10;
