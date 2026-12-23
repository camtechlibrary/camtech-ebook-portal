/*
 Sorter: keeps Google Drive tidy so it matches the e-book portal.
   CamTech eBook Portal /
     STEM Resources / <category> / book.pdf   -> shown in that category
     CamTech Advisor / <advisor name> / book.pdf -> shown under that advisor
     Magazine / <magazine name> / issue.pdf
 Any PDF or EPUB left loose in the main folder or in "STEM Resources" is moved
 into "STEM Resources / <category>", chosen from its file name with the same rules the portal uses.
 Books in "STEM Resources / General Education" are checked again and moved if a better category now matches.
 Files in the other category, advisor or magazine folders are never touched.
 Run as camtech.library: open this project while signed in as camtech.library@camtech.edu.kh.
 If the log says "Access denied", the script ran as another account (only the owner can move files).
 Setup: run startAutoSort once. To stop: run stopAutoSort.
*/
const SORT_ROOT_ID = '15UQ5uulCe7lyz3xQiyZp_5fqHgD59Fa1';
const SORT_STEM_NAME = 'STEM Resources';
const SORT_MAX_MS = 4 * 60 * 1000;

const SORT_RULES = [
  ['Khmer', /[\u1780-\u17ff]|\b(khmer|cambodia\w*|kampuchea|angkor\w*|phnom penh|siem reap|battambang|tonle sap|mekong|funan|chenla|khmer rouge|pol pot|norodom|sihanouk|jayavarman)\b/],
  ['Robotic Engineering', /\b(robot\w*|mechatronic\w*|humanoid\w*|manipulator\w*|ros2?|drones?|uavs?|quadcopter\w*|self driving|autonomous (vehicle|vehicles|system|systems|robot\w*|driving|navigation|car|cars)|kinematic\w*|exoskeleton\w*|legged|quadruped\w*|motion planning|slam|servo\w*)\b/],
  ['Cybersecurity', /\b(cyber\w*|(?<!(food|energy|social|water|job|national|health) )security|secure|cryptograph\w*|cryptology|encryption|privacy|data protection|hack\w*|penetration test\w*|pentest\w*|malware|ransomware|forensic\w*|intrusion|firewall\w*|phishing|vulnerabilit\w*|exploit\w*|owasp|kali|blockchain|zero trust|threat (intelligence|modeling|hunting))\b/],
  ['Business Intelligence', /\b(business intelligence|business analytics|power bi|tableau|data warehous\w*|olap|dashboard\w*|decision support|spreadsheet\w*|excel)\b/],
  ['Data Science & AI Engineering', /\b(artificial intelligence|ai|machine learning|deep learning|neural network\w*|nlp|natural language|computer vision|data scien\w*|data mining|data engineering|big data|data analy\w*|statistic\w*|probability|llms?|large language model\w*|generative|chatgpt|reinforcement learning|pattern recognition|predictive|tensorflow|pytorch|keras|scikit|pandas|recommender\w*|image recognition|speech recognition|bayesian|regression|data|datasets?|visuali[sz]ation|r programming|forecasting|time series|optimi[sz]ation)\b/],
  ['Software Engineering', /\b(software|programming|programmer\w*|coding|code|java|javascript|typescript|python|golang|rust|kotlin|swift|php|ruby|html5?|css3?|react|angular|vue|node ?js|django|flask|spring boot|web (development|design|applications?|apps?|programming)|front ?end|back ?end|full ?stack|mobile (app\w*|development)|android|ios|devops|docker|kubernetes|git|github|agile|scrum|algorithm\w*|data structures?|databases?|sql|mysql|postgres\w*|mongodb|nosql|operating systems?|linux|unix|computer science|computing|cloud|microservice\w*|design patterns?|object oriented|compilers?|unit testing|software testing|apis?|game development|unity|clean code|refactoring|computer networks?|networking|computer architecture|computer organi[sz]ation|computer systems?|computers?|internet|websites?|web|apps?|information technology|information systems?|microsoft office|word processing|digital literacy|it fundamentals)\b|(^| )c(\+\+|#)( |$)/],
  ['Business Intelligence', /\b(business\w*|management|managers?|marketing|finance|financial|accounting|economics?|economy|entrepreneur\w*|start ?ups?|leadership|strateg\w*|project management|supply chain|logistic\w*|invest\w*|banking|sales|negotiat\w*|human resources?|e ?commerce|analytics|trading|stock market)\b/],
  ['Architecture', /\b(architectur\w*|urban (planning|design)|landscape|interior design|building design|buildings?|construction|housing|revit|sketchup|autocad|green building|sustainable design)\b/],
  ['Engineering', /\b(engineering|engineers?|electrical|electronic\w*|circuits?|mechanical|civil|structural|control systems?|control theory|signal processing|signals?|electric\w*|telecommunication\w*|5g|wireless|antenna\w*|embedded|microcontroller\w*|arduino|raspberry pi|iot|internet of things|sensors?|power systems?|renewable|energy|solar|thermodynamic\w*|fluid\w*|materials|manufacturing|automation|plc|vlsi|semiconductor\w*|matlab|simulink|for engineers|engineering mathematics|linear algebra|discrete math\w*|numerical (methods|analysis)|calculus|differential equations?|probability|statistics|statistical|technical writing|problem solving|engineering design|physics|mechanics|optics|electromagneti\w*|technical drawing|cad)\b/],   // shared skills for every tech major; everything else goes to General Education
];
const SORT_FALLBACK = 'General Education';

function sortCategory_(fileName) {
  const t = String(fileName || '').toLowerCase().replace(/\.(pdf|epub)$/i, '')
    .replace(/[_.\-–—()[\]{},;:!?'"/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (const [cat, re] of SORT_RULES) if (re.test(t)) return cat;
  return SORT_FALLBACK;
}

function sortSubfolder_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function sortLooseBooks() {
  const start = Date.now();
  const root = DriveApp.getFolderById(SORT_ROOT_ID);
  const stem = sortSubfolder_(root, SORT_STEM_NAME);
  const cache = {};
  let moved = 0, skipped = 0;
  const general = sortSubfolder_(stem, SORT_FALLBACK);   // re-check General Education: newer rules may now find a better category
  for (const from of [root, stem, general]) {
    const files = from.getFiles();
    while (files.hasNext()) {
      if (Date.now() - start > SORT_MAX_MS) { Logger.log('Time limit: the rest is sorted next run.'); break; }
      const f = files.next();
      const name = f.getName(), type = f.getMimeType();
      if (!(type === 'application/pdf' || type === 'application/epub+zip' || /\.(pdf|epub)$/i.test(name))) { skipped++; continue; }
      const cat = sortCategory_(name);
      if (from === general && cat === SORT_FALLBACK) continue;   // still General Education: leave it
      const dest = cache[cat] || (cache[cat] = sortSubfolder_(stem, cat));
      try { f.moveTo(dest); moved++; Logger.log('Moved: ' + name + '  ->  ' + cat); }
      catch (e) { Logger.log('Could not move ' + name + ': ' + e.message); }
    }
  }
  Logger.log('Done. Moved ' + moved + ' book(s); left ' + skipped + ' non-book file(s) where they are.');
}

function startAutoSort() {
  stopAutoSort();
  ScriptApp.newTrigger('sortLooseBooks').timeBased().everyMinutes(15).create();
  Logger.log('Auto-sort is on: every 15 minutes.');
}
function stopAutoSort() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'sortLooseBooks').forEach((t) => ScriptApp.deleteTrigger(t));
}
