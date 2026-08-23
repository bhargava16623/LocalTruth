/**
 * Seeds SQLite with synthetic Bangalore news articles modeled on real
 * local reporting patterns.
 *
 * Run: npm run seed
 */
import { getDb } from "@/lib/db";
import { getCollectors } from "@/lib/config";
import { ingestRows } from "@/lib/scraping/ingest";
import { ingestAqiRows } from "@/lib/scraping/aqi";
import { recordRun } from "@/lib/scraping/drift";

type Row = {
  url: string;
  title: string;
  body: string;
  published_at: string; // ISO
};

function daysAgo(n: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString();
}

const TOI_ROWS: Row[] = [
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/bellandur-lake-froth-monsoon-2024",
    title: "Bellandur lake overflows again as heavy rain lashes Bengaluru",
    body: "Bellandur was among the worst-hit areas as torrential rain flooded low-lying streets. Waterlogging near Bellandur Junction stranded commuters for hours. Residents accuse civic body of neglecting stormwater drains around Bellandur Lake.",
    published_at: daysAgo(12),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/silk-board-waterlogging-2023",
    title: "Silk Board underpass turns into swimming pool after 40mm rain",
    body: "Silk Board Junction was inundated for the third time this year. Motorists at Central Silk Board reported knee-deep waterlogging. BBMP officials arrived after four hours.",
    published_at: daysAgo(60),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/koramangala-flood-storm-water-drain",
    title: "Koramangala 5th Block residents blame illegal encroachments for flooding",
    body: "Koramangala saw severe flooding overnight. Koramangala 5th Block was the worst affected. Residents allege that storm water drains have been narrowed by construction.",
    published_at: daysAgo(90),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/hsr-layout-flood-monsoon",
    title: "HSR Layout streets submerged; power cut adds to residents' misery",
    body: "HSR Layout Sector 1 was flooded following overnight rain. HSR Sector 2 also reported sewage overflow. Residents took to social media demanding action.",
    published_at: daysAgo(180),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/marathahalli-underpass-flooded",
    title: "Marathahalli underpass shut after flash flood",
    body: "Marathahalli Bridge underpass was closed to traffic after flash flooding. Marathahalli residents said this was the fifth such incident this monsoon.",
    published_at: daysAgo(45),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/koramangala-molestation-fir",
    title: "Koramangala: FIR filed after 24-year-old techie molested near 4th Block",
    body: "A 24-year-old software engineer was allegedly molested by a stranger near Koramangala 4th Block late Saturday night. Police have registered an FIR. Koramangala residents say street lights near the spot have been broken for months.",
    published_at: daysAgo(20),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/whitefield-chain-snatching-women-safety",
    title: "Whitefield sees third chain-snatching this month; women's safety in focus",
    body: "Chain snatching incidents in Whitefield have alarmed residents. Whitefield Main Road was the site of the latest attack. Women's safety in Whitefield has become a talking point in RWA meetings.",
    published_at: daysAgo(15),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/electronic-city-harassment-metro",
    title: "Woman harassed near Electronic City metro station; suspect at large",
    body: "A woman filed a police complaint alleging sexual harassment near Electronic City Phase 1 metro station. Electronic City residents demand better patrolling.",
    published_at: daysAgo(30),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/indiranagar-eve-teasing-bar-district",
    title: "Indiranagar's bar district sees rise in eve-teasing complaints",
    body: "Indiranagar 100 Feet Road has become notorious for eve-teasing incidents around closing hours. Police have promised additional patrols on Indiranagar streets.",
    published_at: daysAgo(75),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/jayanagar-arrested-molestation",
    title: "Jayanagar man arrested for molestation of college student",
    body: "A 32-year-old Jayanagar 4th Block resident was arrested after a college student filed a molestation complaint. Jayanagar police said the accused had a prior case.",
    published_at: daysAgo(200),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/malleshwaram-safe-neighbourhood-survey",
    title: "Malleshwaram tops women's-safety perception survey among old Bengaluru areas",
    body: "A citizen survey ranked Malleshwaram as the safest among old Bengaluru neighborhoods for women. Basavanagudi came second. Respondents cited well-lit main roads.",
    published_at: daysAgo(400),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/basavanagudi-park-attack-women",
    title: "Basavanagudi: Two women attacked while jogging in Bugle Rock Park",
    body: "Two women were attacked by an unidentified man while jogging in a Basavanagudi park. Basavanagudi police have registered a case and increased patrols.",
    published_at: daysAgo(140),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/kr-puram-flood-underpass-year",
    title: "KR Puram railway underpass floods for the sixth time this year",
    body: "KR Puram commuters faced hours of waterlogging as the railway underpass filled up yet again. KR Puram residents demand a permanent drainage solution.",
    published_at: daysAgo(25),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/hsr-layout-cctv-women-safety",
    title: "HSR Layout women residents flag unsafe stretches to police",
    body: "HSR Layout Sector 6 women residents met the DCP demanding action on repeated harassment complaints. HSR Sector 2 was flagged as particularly unsafe after 9pm.",
    published_at: daysAgo(22),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/marathahalli-flood-outer-ring",
    title: "Marathahalli Outer Ring Road flooded, hours-long jam reported",
    body: "Marathahalli Outer Ring Road turned into a waterlogged mess after 2 hours of rain. Marathahalli Junction was submerged knee-deep.",
    published_at: daysAgo(8),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/whitefield-flood-graphite-india",
    title: "Whitefield: Graphite India Road submerged again",
    body: "Whitefield saw fresh waterlogging near Graphite India Road. Whitefield tech park employees complained of hours-long commutes.",
    published_at: daysAgo(17),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/indiranagar-flood-100feet",
    title: "Indiranagar 100 Feet Road waterlogged after brief shower",
    body: "Indiranagar 100 Feet Road residents faced waterlogging even after a short spell of rain. Indiranagar RWA has raised the issue with BBMP repeatedly.",
    published_at: daysAgo(33),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/electronic-city-second-flood",
    title: "Electronic City Phase 1 also inundated as monsoon peaks",
    body: "Electronic City Phase 1 saw its second major flooding this monsoon. Electronic City residents demand permanent drainage overhaul.",
    published_at: daysAgo(14),
  },
  // AIR QUALITY (TOI)
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/bellandur-lake-fire-smog",
    title: "Bellandur lake fire chokes neighbourhood; AQI crosses 320",
    body: "Bellandur residents woke up to thick smog as the lake caught fire again. AQI readings near Bellandur crossed 320, classified as hazardous air. Respiratory illness complaints spiked.",
    published_at: daysAgo(11),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/whitefield-construction-dust-aqi",
    title: "Whitefield AQI hits 'poor' as construction dust blankets streets",
    body: "Whitefield ITPL area recorded PM2.5 levels 4x the safe limit. Construction dust from ongoing metro work is the primary cause. Whitefield RWA has petitioned BMRCL.",
    published_at: daysAgo(9),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/marathahalli-vehicular-pollution",
    title: "Marathahalli chokes on vehicular emissions during peak hours",
    body: "Marathahalli Bridge stretch has become one of the city's most polluted stretches. Vehicular pollution combined with construction dust has pushed AQI to 'poor' category. Marathahalli commuters report burning eyes.",
    published_at: daysAgo(16),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/silk-board-aqi-hotspot",
    title: "Silk Board Junction: PM2.5 levels 5x WHO limit, AQI 280",
    body: "Silk Board Junction remains Bengaluru's most polluted spot. PM2.5 readings hit 5 times the WHO safe limit this week. Silk Board area is now a pollution hotspot.",
    published_at: daysAgo(7),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/koramangala-winter-smog",
    title: "Koramangala under haze as winter smog descends on Bengaluru",
    body: "Koramangala 5th Block residents complain of thick haze in mornings. AQI readings across Koramangala have hovered in 'poor' range for a week. Air pollution complaints are up.",
    published_at: daysAgo(23),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/electronic-city-vehicular-emission",
    title: "Electronic City tech corridor sees AQI spike from vehicular emissions",
    body: "Electronic City Phase 1 AQI touched 'unhealthy' this week. Vehicular pollution from tech-park commute traffic is the leading cause. Electronic City tech employees report respiratory issues.",
    published_at: daysAgo(20),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/hebbal-aqi-monitor-station",
    title: "Hebbal AQI monitoring station records worst readings in three years",
    body: "The Hebbal air quality monitoring station recorded its worst PM2.5 readings in three years. Hebbal Flyover approach roads are particularly affected by vehicular emissions.",
    published_at: daysAgo(26),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/yelahanka-garbage-burning",
    title: "Yelahanka residents blame open garbage burning for spiking AQI",
    body: "Yelahanka New Town residents have complained of frequent open garbage burning. AQI readings in Yelahanka show clear evening spikes coinciding with the burning.",
    published_at: daysAgo(19),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/bellandur-lake-fire-smog-part2",
    title: "Bellandur lake burns for a second night; AQI touches 380",
    body: "Bellandur lake caught fire for a second consecutive night. Bellandur residents evacuated homes as toxic smog spread. AQI touched 380 - hazardous air.",
    published_at: daysAgo(3),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/silk-board-pm25-monitor",
    title: "Silk Board Junction PM2.5 sensor breaks own record",
    body: "Silk Board Junction PM2.5 sensor recorded its worst-ever hourly reading this week. Silk Board area continues to top Bengaluru's pollution charts.",
    published_at: daysAgo(2),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/hsr-layout-metro-dust",
    title: "HSR Layout metro-line dust: AQI in 'unhealthy' for third week",
    body: "HSR Layout AQI has stayed 'unhealthy' for three straight weeks. HSR Sector 1 residents blame metro construction dust. Air pollution complaints filed daily.",
    published_at: daysAgo(5),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/indiranagar-pollution-follow-up",
    title: "Indiranagar air pollution: BBMP promises monitoring drive",
    body: "Indiranagar's chronic air pollution has drawn BBMP attention. Indiranagar 100 Feet Road will get a dedicated AQI monitor. Vehicular pollution is the primary concern.",
    published_at: daysAgo(1),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/electronic-city-mask-advisory",
    title: "Electronic City: Tech parks issue mask advisory as AQI hits 220",
    body: "Electronic City tech parks issued a mask advisory as AQI hit 220. Electronic City Phase 2 employees urged to work from home if respiratory-sensitive.",
    published_at: daysAgo(8),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/marathahalli-bridge-pollution",
    title: "Marathahalli Bridge stretch: PM10 spikes tie to idling traffic",
    body: "Marathahalli Bridge PM10 spikes correlate strongly with peak-hour traffic idling. Marathahalli commuters spend up to 50 minutes exposed daily to hazardous air.",
    published_at: daysAgo(12),
  },
  // SAFETY boosts
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/bellandur-womens-safety-night",
    title: "Bellandur women commuters call late-night ORR stretch unsafe",
    body: "Bellandur ORR stretch, especially near the lake, has been flagged unsafe by women commuters. Bellandur RWA demands more streetlights and beat patrols. Multiple harassment complaints filed.",
    published_at: daysAgo(37),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/silk-board-woman-molested-bus",
    title: "Silk Board: Woman molested at bus stop, suspect at large",
    body: "A 27-year-old woman was molested at the Silk Board bus stop on Tuesday night. Silk Board police have launched a manhunt. Chain snatching also reported nearby.",
    published_at: daysAgo(6),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/hebbal-late-night-crime",
    title: "Hebbal Flyover approach: Two chain-snatching incidents in a week",
    body: "Hebbal Flyover approach roads have seen two chain-snatching cases this week. Hebbal residents demand higher police presence around Hebbal Lake at night.",
    published_at: daysAgo(28),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/sarjapur-eve-teasing-tech-park",
    title: "Sarjapur Road: Eve-teasing complaints near tech parks rise",
    body: "Sarjapur Road women tech employees have flagged multiple eve-teasing incidents near tech park gates. Sarjapur police have promised more patrols.",
    published_at: daysAgo(43),
  },
  // WATER SUPPLY (TOI)
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/whitefield-water-crisis-summer",
    title: "Whitefield water crisis: Residents pay Rs 4000 per tanker",
    body: "Whitefield residents faced acute water shortage this week. Whitefield ITPL area RWAs reported tanker prices touched Rs 4000. BWSSB Cauvery supply has been erratic.",
    published_at: daysAgo(9),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/sarjapur-borewell-dry",
    title: "Sarjapur Road: Borewells run dry, water rationing intensifies",
    body: "Sarjapur Road borewells have run dry across multiple apartments. Sarjapur Main Road residents are on water rationing. Cauvery water supply remains promised but not delivered.",
    published_at: daysAgo(14),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/hsr-layout-water-cut",
    title: "HSR Layout: 3-day water cut announced for Sector 2 pipeline work",
    body: "HSR Layout Sector 2 residents faced a 3-day water supply cut for pipeline maintenance. HSR RWA has requested BWSSB tanker deployment. Dry taps reported across multiple blocks.",
    published_at: daysAgo(6),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/bellandur-cauvery-shortage",
    title: "Bellandur: Cauvery water supply shortage hits apartments",
    body: "Bellandur apartment complexes reported Cauvery water shortage. Bellandur Lake area residents said BWSSB supply was down to 45 minutes a day. Water tanker mafia charges have spiked.",
    published_at: daysAgo(18),
  },
  {
    url: "https://timesofindia.indiatimes.com/city/bengaluru/koramangala-pipeline-burst",
    title: "Koramangala 4th Block: Water pipeline burst floods streets",
    body: "A water pipeline burst near Koramangala 4th Block flooded the street. BWSSB crews arrived after 6 hours. Koramangala residents had no supply for two days.",
    published_at: daysAgo(11),
  },
];

const DECCAN_ROWS: Row[] = [
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/bellandur-lake-encroachment-flooding",
    title: "Bellandur lake encroachment worsens Bengaluru flooding, says report",
    body: "A new report on Bengaluru's stormwater network highlights Bellandur as ground zero for encroachment-driven flooding. Bellandur Lake's shrinking area is directly linked to Bellandur Junction inundation.",
    published_at: daysAgo(35),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/hsr-layout-safety-cameras",
    title: "HSR Layout RWA installs 40 CCTV cameras after chain-snatching spike",
    body: "HSR Layout residents' associations have set up 40 new cameras across HSR Sector 7 in response to a spate of chain-snatching cases. Women safety was a key driver, RWA president said.",
    published_at: daysAgo(50),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/silk-board-junction-drain-cleanup",
    title: "BBMP begins drain cleanup near Silk Board ahead of monsoon",
    body: "BBMP has begun desilting operations near Silk Board Junction. Silk Board residents remain skeptical after years of the same drill.",
    published_at: daysAgo(180),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/sarjapur-road-women-safety-cabs",
    title: "Sarjapur Road: women demand safer late-night cab pickup points",
    body: "Women commuting via Sarjapur Main Road are demanding designated safe pickup points. Sarjapur Road tech park employees cited multiple stalking incidents.",
    published_at: daysAgo(28),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/hebbal-flyover-waterlog",
    title: "Hebbal flyover approach waterlogged; commute time doubles",
    body: "Hebbal Flyover saw severe waterlogging after morning rain. Hebbal Lake overflowed onto adjacent roads. Traffic to the airport was severely disrupted.",
    published_at: daysAgo(70),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/whitefield-itpl-flood-2024",
    title: "Whitefield ITPL office park sees waterlogging for first time in decade",
    body: "Whitefield ITPL saw unprecedented waterlogging during last week's rain. Whitefield residents were shocked as the tech park is usually spared. Storm water outlets were choked.",
    published_at: daysAgo(9),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/btm-layout-harassment-park",
    title: "BTM Layout: woman harassed inside 2nd Stage park, suspect held",
    body: "BTM Layout police arrested a 28-year-old man after a woman was harassed inside a BTM 2nd Stage park. BTM Layout RWA has demanded better lighting.",
    published_at: daysAgo(100),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/jp-nagar-crime-women",
    title: "JP Nagar Phase 7 sees rise in chain-snatching, women residents worried",
    body: "JP Nagar Phase 7 residents are worried after four chain-snatching cases in a fortnight. JP Nagar police say beat patrols have been doubled.",
    published_at: daysAgo(42),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/koramangala-safer-2024-perception",
    title: "Koramangala's late-night vibrancy: safe or not?",
    body: "A Deccan Herald ground report finds Koramangala 5th Block streets remain busy till late but women commuters cited harassment near Koramangala 1st Block quieter stretches.",
    published_at: daysAgo(220),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/silk-board-women-eve-teasing",
    title: "Silk Board bus stop: women commuters report frequent eve-teasing",
    body: "Silk Board Junction bus stop is a hotspot for eve-teasing complaints, women commuters say. Silk Board area RWA has demanded women police pickets.",
    published_at: daysAgo(55),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/indiranagar-late-night-safety-women",
    title: "Indiranagar CCD stretch flagged unsafe for lone women commuters",
    body: "Indiranagar's CCD to CMH Road stretch has seen four harassment complaints this month. Indiranagar residents welfare association demanded more beat patrols.",
    published_at: daysAgo(29),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/marathahalli-women-late-night",
    title: "Marathahalli tech corridor: women employees demand safer late-night transport",
    body: "Marathahalli tech corridor women employees held a protest demanding safer late-night cab shuttles. Marathahalli Bridge stretch was cited as particularly unsafe.",
    published_at: daysAgo(48),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/bellandur-women-safety-audit",
    title: "Bellandur women residents flag dark stretches around lake",
    body: "Bellandur women residents highlighted several dark and unsafe stretches around Bellandur Lake in a citizen safety audit. Bellandur Junction was flagged for late-night harassment.",
    published_at: daysAgo(72),
  },
  // AIR QUALITY (Deccan Herald)
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/indiranagar-aqi-poor-week",
    title: "Indiranagar AQI stays in 'poor' zone for straight week",
    body: "Indiranagar has recorded AQI in the 'poor' range for seven consecutive days. Indiranagar 100 Feet Road stretch shows the worst PM2.5 readings. Air pollution concerns mount among residents.",
    published_at: daysAgo(13),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/hsr-layout-construction-dust",
    title: "HSR Layout: Construction dust push AQI to unhealthy levels",
    body: "HSR Layout has seen AQI touch 'unhealthy' due to construction dust from multiple projects. HSR Sector 2 residents complain of respiratory issues. PM10 readings are 3x safe limit.",
    published_at: daysAgo(18),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/sarjapur-tech-corridor-pollution",
    title: "Sarjapur Road tech corridor: Vehicular pollution alarms residents",
    body: "Sarjapur Road tech corridor AQI has stayed in 'poor' band this month. Vehicular emissions from tech commute traffic is the culprit. Sarjapur residents demand better public transit.",
    published_at: daysAgo(22),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/btm-layout-air-pollution",
    title: "BTM Layout residents launch petition against air pollution",
    body: "BTM Layout 2nd Stage residents filed a petition citing worsening AQI. BTM Layout is close to major arterial roads and pollution has become chronic. Particulate matter readings rising.",
    published_at: daysAgo(41),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/jayanagar-construction-aqi",
    title: "Jayanagar AQI worsens as multiple construction sites active",
    body: "Jayanagar has seen air quality deteriorate to 'poor' as multiple construction projects run concurrently. Jayanagar 4th Block residents cite dust pollution.",
    published_at: daysAgo(30),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/rajajinagar-vehicular-pollution",
    title: "Rajajinagar chokes as vehicular emissions rise",
    body: "Rajajinagar has become one of the most polluted areas of west Bengaluru. Vehicular pollution near Rajajinagar 1st Block and adjacent arterial roads dominates the profile.",
    published_at: daysAgo(48),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/malleshwaram-aqi-station",
    title: "Malleshwaram AQI monitor records rising PM10 through week",
    body: "Malleshwaram's AQI monitoring station recorded steadily rising PM10 all week. Malleshwaram residents blame construction dust and burning of dry leaves.",
    published_at: daysAgo(59),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/jp-nagar-smog-mornings",
    title: "JP Nagar mornings blanketed in smog as winter sets in",
    body: "JP Nagar Phase 7 residents have reported thick early-morning smog. JP Nagar AQI touched 'poor' band for the first time this season. Visibility dropped noticeably.",
    published_at: daysAgo(66),
  },
  // SAFETY / FLOOD boosts (DH)
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/silk-board-flood-week",
    title: "Silk Board Junction flooded twice in one week",
    body: "Silk Board Junction was submerged twice in a single week after brief rains. Silk Board commuters have accused BBMP of ignoring the recurring flooding.",
    published_at: daysAgo(15),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/whitefield-womens-safety-audit",
    title: "Whitefield: Women safety audit finds 60% of ITPL stretch poorly lit",
    body: "A Whitefield women safety audit found that 60% of the Whitefield ITPL approach roads are poorly lit. Whitefield Main Road stretches remain risky for lone women.",
    published_at: daysAgo(52),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/electronic-city-safety-drive",
    title: "Electronic City women employees demand campus-to-cab safe walk protocol",
    body: "Electronic City women employees have petitioned tech companies for campus-to-cab safe walk protocols. Electronic City Phase 2 stretches have seen harassment reports.",
    published_at: daysAgo(46),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/btm-layout-second-flood",
    title: "BTM Layout floods again as drains choke",
    body: "BTM Layout 2nd Stage roads flooded again after choked drains overflowed. BTM Layout residents shared videos of knee-deep water on social media.",
    published_at: daysAgo(24),
  },
  // WATER SUPPLY (DH)
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/marathahalli-water-crisis-tankers",
    title: "Marathahalli tech corridor faces worst water crisis in a decade",
    body: "Marathahalli apartments have relied entirely on private tankers for a fortnight. Marathahalli residents allege tanker mafia is exploiting the BWSSB supply gap.",
    published_at: daysAgo(13),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/electronic-city-water-rationing",
    title: "Electronic City Phase 2: BWSSB imposes strict water rationing",
    body: "Electronic City Phase 2 apartments are now on strict water rationing. Electronic City tech park RWAs demand emergency Cauvery water supply. Borewells continue to run dry.",
    published_at: daysAgo(21),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/indiranagar-bwssb-supply-cut",
    title: "Indiranagar residents face 4-day BWSSB supply cut",
    body: "Indiranagar residents were hit by a 4-day BWSSB supply cut for pipeline repair. Indiranagar 100 Feet Road RWA complained of tanker mafia pricing during the outage.",
    published_at: daysAgo(28),
  },
  {
    url: "https://www.deccanherald.com/india/karnataka/bengaluru/hebbal-water-contamination",
    title: "Hebbal: Sewage-water contamination affects 800 households",
    body: "Hebbal residents reported sewage-water mixing in taps. Hebbal Flyover area BWSSB pipeline was flagged for contamination. Water quality concerns force families to buy bottled water.",
    published_at: daysAgo(17),
  },
];

const HINDU_ROWS: Row[] = [
  {
    url: "https://www.thehindu.com/news/cities/bangalore/bellandur-encroachment-demolition-notices",
    title: "Bellandur: 30 illegal constructions get demolition notices",
    body: "The BBMP has issued demolition notices to 30 properties in Bellandur said to have encroached upon storm water drains. Bellandur ward councillor welcomed the move.",
    published_at: daysAgo(18),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/marathahalli-molestation-arrest",
    title: "Marathahalli: Auto driver arrested for molesting passenger",
    body: "A Marathahalli auto driver was arrested after a woman passenger filed a molestation complaint. Marathahalli police say the accused had been operating in the Marathahalli Bridge area.",
    published_at: daysAgo(11),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/whitefield-women-safety-audit",
    title: "Whitefield safety audit flags 80 dark spots for women",
    body: "A Whitefield safety audit conducted by NGO volunteers identified 80 poorly-lit stretches. Whitefield Main Road tops the list.",
    published_at: daysAgo(65),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/electronic-city-flood-tech-park",
    title: "Electronic City Phase 2 tech park flooded, employees stranded",
    body: "Electronic City Phase 2 saw its worst flooding in years. Electronic City tech park employees were stranded overnight. E-City drainage system was overwhelmed.",
    published_at: daysAgo(6),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/yelahanka-women-attack-park",
    title: "Yelahanka New Town: Woman attacked by stranger near park",
    body: "A woman was attacked by an unidentified stranger near a Yelahanka New Town park. Yelahanka police have launched a manhunt.",
    published_at: daysAgo(80),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/banashankari-safer-neighborhood",
    title: "Banashankari 3rd Stage: RWA-led safety walks reduce late-night incidents",
    body: "Banashankari 3rd Stage's RWA safety walk initiative has been credited with a drop in reported incidents. Banashankari residents say the community-led model should be replicated.",
    published_at: daysAgo(300),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/rajajinagar-street-attack",
    title: "Rajajinagar: Two men held after attempted robbery of woman",
    body: "Rajajinagar 1st Block police arrested two men who allegedly tried to rob a woman at knifepoint. Rajajinagar RWA has demanded more patrols.",
    published_at: daysAgo(110),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/hebbal-lake-overflow-monsoon-2025",
    title: "Hebbal Lake overflow floods surrounding neighbourhoods",
    body: "Hebbal Lake overflowed for the second time this monsoon. Hebbal residents faced knee-deep waterlogging on approach roads.",
    published_at: daysAgo(4),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/yeshwanthpur-crime-arrest",
    title: "Yeshwanthpur: Serial molestation suspect finally arrested",
    body: "A suspect wanted in multiple molestation cases across Yeshwanthpur was arrested. Yeshwanthpur police credit CCTV coverage for the breakthrough.",
    published_at: daysAgo(160),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/sarjapur-road-flood-tech-corridor",
    title: "Sarjapur Road tech corridor flooded, commuters stranded",
    body: "Sarjapur Road saw its worst waterlogging in years. Sarjapur Main Road commuters spent hours in stranded traffic. Sarjapur residents blamed choked drains.",
    published_at: daysAgo(38),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/hsr-layout-flood-sector-6",
    title: "HSR Layout Sector 6 flooded after heavy overnight rain",
    body: "HSR Layout Sector 6 was among the worst affected by overnight rain. HSR Layout residents said the drains had not been desilted in months.",
    published_at: daysAgo(21),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/koramangala-flood-4th-block",
    title: "Koramangala 4th Block: Rainwater enters ground-floor homes",
    body: "Koramangala 4th Block residents reported rainwater entering their homes after Tuesday's downpour. Koramangala storm water drains overflowed at multiple points.",
    published_at: daysAgo(31),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/btm-layout-flood-monsoon",
    title: "BTM Layout streets waterlogged; commuters wade knee-deep",
    body: "BTM Layout 2nd Stage roads turned into streams after 90 minutes of rain. BTM Layout residents said this was the worst waterlogging they had seen this year.",
    published_at: daysAgo(19),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/jayanagar-safety-cctv-drive",
    title: "Jayanagar RWA installs 60 CCTVs in women-safety drive",
    body: "Jayanagar 4th Block RWA has installed 60 CCTV cameras across residential lanes as part of a women-safety drive. Jayanagar residents welcomed the initiative.",
    published_at: daysAgo(55),
  },
  // AIR QUALITY (The Hindu)
  {
    url: "https://www.thehindu.com/news/cities/bangalore/kr-puram-vehicular-pollution-underpass",
    title: "KR Puram: PM2.5 spikes near underpass due to idling traffic",
    body: "KR Puram railway underpass area recorded PM2.5 spikes tied to hours-long idling traffic. KR Puram commuters exposed to hazardous air daily.",
    published_at: daysAgo(17),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/banashankari-dust-pollution",
    title: "Banashankari residents flag chronic dust pollution",
    body: "Banashankari 3rd Stage residents flagged chronic dust pollution from unpaved stretches and construction. Banashankari AQI regularly touches 'poor' band.",
    published_at: daysAgo(39),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/yeshwanthpur-construction-aqi",
    title: "Yeshwanthpur: Metro-line construction pushes AQI into unhealthy zone",
    body: "Yeshwanthpur has seen AQI slide into 'unhealthy' territory. Metro line construction dust and vehicular emissions are the primary drivers. Yeshwanthpur residents have petitioned BMRCL.",
    published_at: daysAgo(31),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/basavanagudi-winter-smog",
    title: "Basavanagudi under morning smog as winter deepens",
    body: "Basavanagudi mornings have grown thick with smog. Basavanagudi residents report burning eyes and respiratory illness spike. AQI readings track worsening trend.",
    published_at: daysAgo(58),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/koramangala-aqi-monitor-station",
    title: "Koramangala AQI monitor: PM2.5 crossed WHO limit 22 of 30 days",
    body: "Koramangala's AQI monitor recorded PM2.5 levels crossing WHO limits on 22 of the last 30 days. Koramangala 4th Block residents are worst-hit by vehicular emissions.",
    published_at: daysAgo(12),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/hebbal-flyover-emissions",
    title: "Hebbal Flyover: Continuous idling traffic drives PM2.5 spike",
    body: "Hebbal Flyover has become a chronic pollution corridor. Hebbal PM2.5 readings show clear peaks during rush hour when traffic idles for 30+ minutes.",
    published_at: daysAgo(35),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/yelahanka-air-quality-drop",
    title: "Yelahanka Old Town: AQI drop of concern to residents",
    body: "Yelahanka Old Town residents reported a marked AQI drop. Open garbage burning and construction dust are the likely contributors. Air pollution complaints rising.",
    published_at: daysAgo(73),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/whitefield-second-aqi-alert",
    title: "Whitefield issued second AQI alert of the month",
    body: "Whitefield received its second AQI alert this month. Whitefield ITPL area readings hit 'unhealthy' band. Employees at Whitefield tech parks urged to mask up.",
    published_at: daysAgo(4),
  },
  // FLOOD / SAFETY boosts (Hindu)
  {
    url: "https://www.thehindu.com/news/cities/bangalore/jp-nagar-flood-monsoon-2025",
    title: "JP Nagar Phase 7 waterlogged for third time this monsoon",
    body: "JP Nagar Phase 7 saw waterlogging for the third time this monsoon. JP Nagar residents demand a drainage audit. Storm water outlets remain choked.",
    published_at: daysAgo(27),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/hebbal-womens-safety-flyover",
    title: "Hebbal: Woman harassed on Flyover approach; police tighten patrols",
    body: "A woman was harassed on the Hebbal Flyover approach late Wednesday. Hebbal police have tightened night patrols. Women's safety in Hebbal a growing concern.",
    published_at: daysAgo(9),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/sarjapur-crime-tech-park",
    title: "Sarjapur Road: Chain-snatching outside tech park entrance",
    body: "A woman was accosted by chain snatchers just outside a Sarjapur Road tech park gate. Sarjapur police are reviewing CCTV footage. Sarjapur residents demand more patrols.",
    published_at: daysAgo(14),
  },
  // WATER SUPPLY (Hindu)
  {
    url: "https://www.thehindu.com/news/cities/bangalore/whitefield-water-shortage-second",
    title: "Whitefield residents stage second water-shortage protest",
    body: "Whitefield residents held a second protest over water shortage. Whitefield ITPL RWAs said BWSSB Cauvery supply has been unreliable for six months. Tanker prices have doubled.",
    published_at: daysAgo(5),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/sarjapur-cauvery-supply-lag",
    title: "Sarjapur Road: Cauvery supply pipeline delay hits 1200 homes",
    body: "Sarjapur Road Cauvery supply pipeline extension has been delayed by 8 months. Sarjapur residents rely on tankers costing Rs 3500 per load.",
    published_at: daysAgo(26),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/koramangala-groundwater-depletion",
    title: "Koramangala 5th Block: Groundwater depletion accelerating",
    body: "Koramangala 5th Block borewell water tables have dropped 30 feet in a year. Koramangala residents facing supply disruption. Water crisis expected to worsen.",
    published_at: daysAgo(35),
  },
  {
    url: "https://www.thehindu.com/news/cities/bangalore/hebbal-tanker-mafia",
    title: "Hebbal: Tanker mafia grip tightens as BWSSB supply falters",
    body: "Hebbal residents allege tanker mafia has cornered the supply market. Hebbal Lake area apartments now pay 3x normal tanker rates. BWSSB Cauvery water remains promised but delayed.",
    published_at: daysAgo(31),
  },
];

type OaqRow = {
  monitor_id: string;
  monitor_name: string;
  lat: number;
  lng: number;
  aqi: number;
  pm25: number;
  pm10: number;
  reading_at: string;
};

function hoursAgo(n: number): string {
  const d = new Date();
  d.setUTCHours(d.getUTCHours() - n);
  return d.toISOString();
}

const OAQ_ROWS: OaqRow[] = [
  { monitor_id: "oaq-blr-silk-board",       monitor_name: "Silk Board Junction",   lat: 12.9174, lng: 77.6229, aqi: 287, pm25: 142, pm10: 218, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-bellandur",        monitor_name: "Bellandur Lake",         lat: 12.9296, lng: 77.6779, aqi: 246, pm25: 118, pm10: 189, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-hebbal",           monitor_name: "Hebbal Flyover",         lat: 13.0359, lng: 77.5970, aqi: 231, pm25: 108, pm10: 176, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-whitefield",       monitor_name: "Whitefield ITPL",        lat: 12.9698, lng: 77.7499, aqi: 218, pm25: 99,  pm10: 168, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-marathahalli",     monitor_name: "Marathahalli Bridge",    lat: 12.9591, lng: 77.6974, aqi: 224, pm25: 104, pm10: 172, reading_at: hoursAgo(2) },
  { monitor_id: "oaq-blr-electronic-city",  monitor_name: "Electronic City Phase 1",lat: 12.8399, lng: 77.6770, aqi: 197, pm25: 88,  pm10: 154, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-hsr",              monitor_name: "HSR Layout Sector 2",    lat: 12.9116, lng: 77.6474, aqi: 189, pm25: 82,  pm10: 148, reading_at: hoursAgo(2) },
  { monitor_id: "oaq-blr-koramangala",      monitor_name: "Koramangala 4th Block",  lat: 12.9352, lng: 77.6245, aqi: 176, pm25: 76,  pm10: 138, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-indiranagar",      monitor_name: "Indiranagar 100 Feet",   lat: 12.9784, lng: 77.6408, aqi: 168, pm25: 71,  pm10: 132, reading_at: hoursAgo(3) },
  { monitor_id: "oaq-blr-sarjapur",         monitor_name: "Sarjapur Tech Corridor", lat: 12.9099, lng: 77.6871, aqi: 172, pm25: 74,  pm10: 135, reading_at: hoursAgo(2) },
  { monitor_id: "oaq-blr-btm",              monitor_name: "BTM 2nd Stage",          lat: 12.9166, lng: 77.6101, aqi: 158, pm25: 66,  pm10: 122, reading_at: hoursAgo(2) },
  { monitor_id: "oaq-blr-jayanagar",        monitor_name: "Jayanagar 4th Block",    lat: 12.9308, lng: 77.5838, aqi: 132, pm25: 54,  pm10: 108, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-jp-nagar",         monitor_name: "JP Nagar Phase 7",       lat: 12.9081, lng: 77.5851, aqi: 141, pm25: 58,  pm10: 114, reading_at: hoursAgo(3) },
  { monitor_id: "oaq-blr-yelahanka",        monitor_name: "Yelahanka New Town",     lat: 13.1005, lng: 77.5963, aqi: 154, pm25: 63,  pm10: 119, reading_at: hoursAgo(1) },
  { monitor_id: "oaq-blr-kr-puram",         monitor_name: "KR Puram Underpass",     lat: 13.0079, lng: 77.6957, aqi: 209, pm25: 94,  pm10: 162, reading_at: hoursAgo(2) },
  { monitor_id: "oaq-blr-malleshwaram",     monitor_name: "Malleshwaram Station",   lat: 13.0035, lng: 77.5647, aqi: 128, pm25: 51,  pm10: 104, reading_at: hoursAgo(4) },
  { monitor_id: "oaq-blr-basavanagudi",     monitor_name: "Basavanagudi",           lat: 12.9422, lng: 77.5731, aqi: 119, pm25: 47,  pm10: 98,  reading_at: hoursAgo(2) },
  { monitor_id: "oaq-blr-banashankari",     monitor_name: "Banashankari 3rd Stage", lat: 12.9250, lng: 77.5468, aqi: 137, pm25: 56,  pm10: 111, reading_at: hoursAgo(3) },
  { monitor_id: "oaq-blr-rajajinagar",      monitor_name: "Rajajinagar 1st Block",  lat: 12.9915, lng: 77.5545, aqi: 146, pm25: 60,  pm10: 116, reading_at: hoursAgo(2) },
  { monitor_id: "oaq-blr-yeshwanthpur",     monitor_name: "Yeshwanthpur",           lat: 13.0284, lng: 77.5546, aqi: 152, pm25: 62,  pm10: 118, reading_at: hoursAgo(1) },
];

const CITIZEN_MATTERS_ROWS: Row[] = [
  {
    url: "https://citizenmatters.in/bengaluru-cauvery-river-water-supply/",
    title:
      "What data says about Bengaluru's alternatives to Cauvery water",
    body: "Bengaluru pumps Cauvery water 100 km at 350 m elevation, costing BWSSB Rs 3 crore/day in electricity. Bellandur Lake, Hebbal Lake and neighbourhood tanks were the historical answer; today many are dry or encroached. A Bengaluru Water Datajam looked at ward-level solutions for water crisis, groundwater depletion and rainwater retention across the city.",
    published_at: daysAgo(72),
  },
  {
    url: "https://citizenmatters.in/whitefield-borewell-groundwater-depletion",
    title:
      "Whitefield's borewell economy is running dry, warns citizen data",
    body: "Whitefield apartments have drilled deeper and deeper: from 300 ft in 2015 to 1400 ft today. Whitefield ITPL corridor now spends Rs 2.5 crore/month on private tankers. Water crisis is worst in April-May. Groundwater depletion is accelerating faster than BWSSB Cauvery Stage 5 rollout.",
    published_at: daysAgo(41),
  },
  {
    url: "https://citizenmatters.in/sarjapur-tanker-mafia-explainer",
    title:
      "Explainer: How Sarjapur Road's water tanker economy works",
    body: "Sarjapur Road has become the epicentre of Bangalore's tanker mafia. Sarjapur Main Road apartments pay Rs 3000-5000 per 6000 litre tanker. BWSSB Cauvery supply covers only 40% of Sarjapur demand; the rest is borewell + tanker. Residents report tanker mafia coordinating supply cuts to spike prices.",
    published_at: daysAgo(28),
  },
  {
    url: "https://citizenmatters.in/bellandur-lake-froth-encroachment",
    title:
      "Bellandur Lake: Two decades of froth, encroachment, and stalled cleanup",
    body: "Bellandur Lake, once Bangalore's largest waterbody, is now infamous for toxic froth and fire. Bellandur ward has lost 40% of its stormwater drain network to encroachment. Bellandur Junction floods every monsoon because runoff has nowhere to go. Bellandur residents' RWAs have petitioned NGT repeatedly.",
    published_at: daysAgo(55),
  },
  {
    url: "https://citizenmatters.in/hsr-layout-water-audit-2026",
    title:
      "HSR Layout water audit: Where does every litre come from?",
    body: "A citizen audit of HSR Layout found 62% of water comes from BWSSB Cauvery, 28% from borewells, 10% from tankers. HSR Sector 2 borewells have dropped 45 feet in five years. HSR residents pushed BWSSB for pipeline expansion but supply cuts continue every summer.",
    published_at: daysAgo(19),
  },
  {
    url: "https://citizenmatters.in/hebbal-lake-restoration",
    title:
      "Hebbal Lake restoration: What the data shows about ecosystem recovery",
    body: "Hebbal Lake restoration has improved water quality but Hebbal Flyover area still floods after heavy rain. Hebbal residents note BWSSB Cauvery supply reaches the area but water contamination remains a concern near the lake. Migratory bird count is up 22% year-over-year.",
    published_at: daysAgo(83),
  },
  {
    url: "https://citizenmatters.in/yelahanka-groundwater-crisis",
    title:
      "Yelahanka groundwater crisis: Borewells drop 60 feet in a decade",
    body: "Yelahanka New Town borewells have dropped an average 60 feet since 2015. Yelahanka apartments increasingly rely on private tankers. BWSSB Cauvery Stage 5 promises Yelahanka coverage by 2027. Yelahanka lake rejuvenation has helped groundwater in pockets.",
    published_at: daysAgo(37),
  },
  {
    url: "https://citizenmatters.in/koramangala-storm-water-drain-audit",
    title:
      "Koramangala storm-water drain audit: 34% of drains choked",
    body: "A ward-level audit of Koramangala found 34% of storm-water drains fully choked and another 22% partially. Koramangala 4th Block and Koramangala 5th Block are the worst affected. Every monsoon Koramangala floods at the same three junctions. BBMP has cleared drains twice in six months.",
    published_at: daysAgo(46),
  },
];

const BLR_MIRROR_ROWS: Row[] = [
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/others/1-cm-of-rain-can-cause-floods-in-bengaluru/articleshow/99416059.cms",
    title: "1 cm of rain can cause floods in Bengaluru: KSNDMC report",
    body: "The Karnataka State Natural Disaster Monitoring Centre identified 226 flood-prone points in Bengaluru. Even 1 cm of rain can waterlog specific areas. Above 4 cm, KR Puram, Krishnarajapuram and ITPB main road become vulnerable. Above 5 cm, Bellandur, Bellandur Junction and areas near HAL flood. Above 10 cm, Marathahalli Bridge and low-lying stretches inundate. Waterlogging exposes Bangalore's stormwater drain gaps.",
    published_at: daysAgo(24),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/civic/whitefield-water-supply-protest",
    title: "Whitefield residents block ORR over water shortage",
    body: "Whitefield ITPL residents blocked Outer Ring Road for two hours protesting water shortage. Whitefield RWA president said Cauvery supply had failed for 11 days. BWSSB tanker deployment is inconsistent. Water crisis continues to hit Whitefield Main Road apartments.",
    published_at: daysAgo(8),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/crime/koramangala-mugging-late-night",
    title: "Koramangala 5th Block: Late-night muggings surge, women scared",
    body: "Koramangala 5th Block has seen 6 mugging incidents in two weeks. Koramangala residents, especially women returning from pubs, report harassment near the ring road. Koramangala police have promised more beat patrols on 80 Feet Road.",
    published_at: daysAgo(6),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/civic/hsr-flooding-monsoon",
    title: "HSR Layout Sector 7 flooded for 4th time this monsoon",
    body: "HSR Layout Sector 7 residents woke up to knee-deep water after overnight rain. HSR Sector 7 has flooded four times this monsoon. Stormwater drains are choked. HSR RWA has escalated to BBMP twice.",
    published_at: daysAgo(15),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/crime/indiranagar-woman-molested-100-feet-road",
    title: "Indiranagar 100 Feet Road: Woman molested by bike-borne men",
    body: "A woman was molested by two bike-borne men on Indiranagar 100 Feet Road late Saturday night. Indira Nagar police have launched a manhunt. Indiranagar has seen three similar incidents in a month. Women residents demand better street lighting.",
    published_at: daysAgo(4),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/civic/bellandur-lake-froth-again",
    title: "Bellandur Lake froths over ORR after early rain",
    body: "Bellandur Lake frothed over Outer Ring Road once again after early rain. Bellandur Junction commuters had to wade through foam. Bellandur residents say cleanup promises have not translated to action. Nearby storm water drain overflowed onto the service road.",
    published_at: daysAgo(31),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/crime/marathahalli-chain-snatching-cctv",
    title: "Marathahalli Bridge: Chain snatchers caught on CCTV",
    body: "Marathahalli Bridge CCTV footage shows chain snatchers targeting women commuters. Marathahalli police say the same duo may be behind five recent incidents. Marathahalli residents demand faster arrests.",
    published_at: daysAgo(11),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/civic/electronic-city-water-tanker-price",
    title: "Electronic City Phase 2: Water tanker prices touch Rs 4500",
    body: "Electronic City Phase 2 apartments paid Rs 4500 per tanker last week, a record. Electronic City residents say BWSSB Cauvery supply has been erratic. Water crisis has worsened as borewells dry up. Tanker mafia allegations resurface.",
    published_at: daysAgo(17),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/civic/yelahanka-flooded-underpass",
    title: "Yelahanka underpass floods, commuters stranded 3 hours",
    body: "Yelahanka underpass was fully flooded after 40 minutes of rain. Yelahanka New Town commuters were stranded for three hours. BBMP crews arrived late. Yelahanka residents question why the pump does not work in every monsoon.",
    published_at: daysAgo(21),
  },
  {
    url: "https://bangaloremirror.indiatimes.com/bangalore/civic/jp-nagar-smog-morning-walkers",
    title: "JP Nagar morning walkers report worsening smog and PM2.5",
    body: "JP Nagar Phase 7 morning walkers say smog and air pollution have worsened. JP Nagar AQI recorded 'poor' band on 11 of the last 14 mornings. Residents blame construction dust and traffic pollution. PM2.5 spike in early winter.",
    published_at: daysAgo(9),
  },
];

function seed() {
  const collectors = getCollectors();
  const db = getDb();

  console.log("Migrating mentions table to support 'air' categoryâ€¦");
  db.exec(`
    DROP TABLE IF EXISTS mentions;
    CREATE TABLE mentions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      article_id TEXT NOT NULL,
      locality_id TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('flood', 'safety', 'air', 'water', 'other')),
      snippet TEXT,
      FOREIGN KEY (article_id) REFERENCES articles(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_mentions_locality ON mentions(locality_id);
    CREATE INDEX IF NOT EXISTS idx_mentions_category ON mentions(category);
    CREATE INDEX IF NOT EXISTS idx_mentions_article ON mentions(article_id);
  `);

  console.log("Clearing existing dataâ€¦");
  db.exec(`DELETE FROM articles; DELETE FROM heal_events; DELETE FROM aqi_readings;`);

  const toi = collectors[0];
  const dh = collectors[1];
  const hindu = collectors[2];
  const oaq = collectors[3];
  const cm = collectors[4];
  const bm = collectors[5];

  const runs = [
    { c: toi, rows: TOI_ROWS },
    { c: dh, rows: DECCAN_ROWS },
    { c: hindu, rows: HINDU_ROWS },
    { c: cm, rows: CITIZEN_MATTERS_ROWS },
    { c: bm, rows: BLR_MIRROR_ROWS },
  ];

  for (const { c, rows } of runs) {
    console.log(`Seeding ${c.source} (${c.id}) with ${rows.length} rowsâ€¦`);
    const summary = ingestRows(c.id, c.source, rows);
    console.log("  â†’", summary);
    recordRun(c.id, c.source, rows.length);
  }

  if (oaq) {
    console.log(`Seeding ${oaq.source} (${oaq.id}) with ${OAQ_ROWS.length} monitorsâ€¦`);
    const summary = ingestAqiRows(oaq.id, oaq.source, OAQ_ROWS);
    console.log("  â†’", summary);
    recordRun(oaq.id, oaq.source, OAQ_ROWS.length);
  }

  console.log("\nDone. Open http://localhost:3000 after `npm run dev`.");
}

seed();
