# Resume bullets and LinkedIn post (v0.1 numbers; update after M6)

## Resume bullets (pick 2–3)
- Built **StormReady SC**, a hurricane-risk and shelter-planning dashboard for South Carolina's 46 counties (Python, SQL, scikit-learn, React, Leaflet). It processes 54.7K NOAA storm-track records into county hazard features.
- Trained and validated a county disaster-risk model on 2,547 counties using leave-states-out cross-validation: **ROC-AUC 0.96, PR-AUC 0.93, Brier score 10% better** than a coast-distance baseline. The count model cut error on FEMA declarations by 55%.
- Designed a SQLite schema and analysis queries (CTEs, window functions) linking NOAA tracks, FEMA declarations and Census population. Found that **2.9M South Carolinians (61%) live in very-high-risk counties.**
- Stress-tested the model on post-training storms: it caught all 3 Hurricane Ian aid counties in its top 10 and missed Helene's inland damage. I used that miss to scope rainfall and terrain features for v0.2.
- Shipped with pytest and Vitest tests, a one-command rebuild (`make all`, about 10 s) and GitHub Actions CI/CD to GitHub Pages.

## LinkedIn post (draft)
Which South Carolina counties are most likely to need hurricane disaster help, and can a model tell ahead of time? I first worked on this problem in my Hurricane Relief Management System, which helped people find the nearest shelter. This time I wanted the data and the model behind it.

So I built StormReady SC 🌀
• 70+ years of NOAA hurricane tracks, turned into hazard features for every county east of the Rockies
• A SQL database joining storms, FEMA disaster declarations and population
• A risk model validated on states it never saw (ROC-AUC 0.96)
• An interactive map: risk by county, every storm that hit SC since 1950, and a nearest-shelter finder

The part I learned the most from was where it failed. The model ranked Charleston, Georgetown and Horry at the top, and those were exactly the counties that needed housing aid after Ian. Then Helene hit the Upstate, hundreds of miles inland, and the model missed it completely. Coastal track history can't see inland flooding, so rainfall and terrain are next.

Also, distance to the coast alone gets you most of the way. Being honest about your baseline matters.

Live demo: https://kevinbenii.github.io/stormready-sc/ · Code: https://github.com/kevinbenii/stormready-sc
#GIS #MachineLearning #DataAnalytics #SouthCarolina #HurricanePreparedness #UofSC
