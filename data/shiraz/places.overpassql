[out:json][timeout:90];
(
 node["place"~"suburb|neighbourhood|quarter|town|village"](29.50,52.38,29.76,52.68);
 way["place"~"suburb|neighbourhood|quarter"](29.50,52.38,29.76,52.68);
 relation["place"~"suburb|neighbourhood|quarter"](29.50,52.38,29.76,52.68);
);
out center tags;
