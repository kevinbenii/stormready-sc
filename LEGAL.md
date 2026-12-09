# Terms, disclaimer and third-party licenses

## Disclaimer (read before using the dashboard)
StormReady SC is an **educational portfolio demo**. It is not an official forecast,
evacuation order, insurance rating or engineering assessment. Risk tiers come from a
statistical model trained on historical data and can be wrong (the model missed
Hurricane Helene's inland impact in its 2024 back-test). Shelter points are placeholders.
In an emergency, follow the South Carolina Emergency Management Division (scemd.org),
the National Hurricane Center and local officials. The software and data are provided
"as is", without warranty, and the author is not liable for decisions made with them.

## Privacy
The dashboard is a static site. It has no accounts, cookies, analytics or server, and it
sends nothing you do to the author. Your browser requests map tiles from the OpenStreetMap tile servers,
which see your IP address like any website does (OSMF privacy policy applies).

## Code license
See `LICENSE`. Code by Kevin Beni, all rights reserved unless a separate license is agreed.

## Third-party data
| Data | Owner | License / status | Notes |
|---|---|---|---|
| HURDAT2 best-track | NOAA National Hurricane Center | US Government work, public domain (17 U.S.C. §105) | Copy via public GitHub mirror; `make fetch-official` refreshes from NOAA |
| Disaster declarations | FEMA (OpenFEMA) | Public domain; OpenFEMA terms ask you not to imply FEMA endorsement | Copies via public GitHub mirrors; `make fetch-official` refreshes from OpenFEMA |
| County boundaries, population | US Census Bureau | Public domain | v0.1 copy via plotly/datasets (MIT) |
| Coastline | Natural Earth | Public domain | |
| Map tiles | © OpenStreetMap contributors | OSM data: ODbL 1.0; tiles under the OSMF tile usage policy | Attribution shown on the map |

No FEMA, NOAA, Census or State of South Carolina endorsement is implied.

## Third-party software
React and React DOM (MIT), Leaflet (BSD-2-Clause), react-leaflet (Hippocratic License 2.1), Vite (MIT), Vitest (MIT), NumPy (BSD-3), pandas (BSD-3), scikit-learn (BSD-3),
requests (Apache-2.0), pytest (MIT). Full texts ship in each package.
Inter typeface (SIL Open Font License 1.1, self-hosted; license text in `web/src/kb/fonts/OFL-Inter.txt`). GitHub mark from Octicons (MIT).

